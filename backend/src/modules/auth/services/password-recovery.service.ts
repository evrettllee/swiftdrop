import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerException, ThrottlerStorage } from '@nestjs/throttler';
import { and, eq, isNull } from 'drizzle-orm';
import { ROW_LOCK_NO_KEY_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { DEFAULT_THROTTLER_NAME, THROTTLE_ERROR_MESSAGE } from '@/common/constants/http.constants';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { describeError } from '@/common/utils/describe-error';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { roles, users } from '@/database/schema';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { MailDeliveryError } from '@/integrations/mail/errors/mail-delivery.error';
import { mailFailureOf } from '@/integrations/mail/utils/mail-failure';
import { TIMEOUT_ERROR_CODE } from '@/modules/service-failures/constants/service-failures.constants';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  FORGOT_PASSWORD_EMAIL_THROTTLE_LIMIT,
  FORGOT_PASSWORD_EMAIL_THROTTLE_TTL_MS,
  FORGOT_PASSWORD_RESPONSE_MESSAGE,
  PASSWORD_LINK_LOG_MESSAGES as LOG,
  PASSWORD_LINK_ROLES,
  PASSWORD_RECOVERY_CONCURRENCY,
  PASSWORD_RECOVERY_QUEUE_CAPACITY,
  PASSWORD_RECOVERY_SMTP_TIMEOUT_MS,
} from '../constants/password-links.constants';
import type { ForgotPasswordResponse } from '../dto/forgot-password.dto';
import { buildPasswordRecoveryMail } from '../mail/password-recovery.mail';
import { BoundedAsyncDispatcher, withBoundedTimeout } from '../utils/bounded-dispatcher';
import { isInvitedStaff } from '../utils/invited-staff';
import { hashOpaqueToken } from '../utils/opaque-token';
import { buildSetPasswordUrl } from '../utils/set-password-url';
import { PasswordLinksService } from './password-links.service';

const ALLOWED_ROLES = new Set<string>(PASSWORD_LINK_ROLES);
const EMAIL_THROTTLE_KEY_PREFIX = 'forgot-password:email:';

type IssuedRecovery = {
  userId: number;
  email: string;
  firstName: string;
  token: string;
  expiresAt: Date;
};

function isEligibleForRecovery(user: UserWithRole | undefined): user is UserWithRole {
  return (
    user !== undefined &&
    !user.isBlocked &&
    user.deletedAt === null &&
    ALLOWED_ROLES.has(user.roleName) &&
    user.emailVerifiedAt !== null &&
    !isInvitedStaff(user)
  );
}

@Injectable()
export class PasswordRecoveryService implements OnModuleDestroy {
  private readonly logger = new Logger(PasswordRecoveryService.name);
  private readonly dispatcher: BoundedAsyncDispatcher<string>;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ThrottlerStorage) private readonly throttlerStorage: ThrottlerStorage,
    private readonly passwordLinks: PasswordLinksService,
    private readonly mail: MailGateway,
    private readonly config: ConfigService,
    private readonly failures: ServiceFailuresService,
  ) {
    this.dispatcher = new BoundedAsyncDispatcher(
      PASSWORD_RECOVERY_QUEUE_CAPACITY,
      PASSWORD_RECOVERY_CONCURRENCY,
      (email) => this.processRecovery(email),
      (error) => this.logger.error(`${LOG.RECOVERY_WORKER_FAILED}: ${describeError(error)}`),
    );
  }

  onModuleDestroy(): Promise<void> {
    return this.dispatcher.close();
  }

  waitForIdle(): Promise<void> {
    return this.dispatcher.waitForIdle();
  }

  async requestRecovery(email: string): Promise<ForgotPasswordResponse> {
    await this.enforceEmailThrottle(email);

    if (!this.dispatcher.enqueue(email)) {
      this.logger.warn(LOG.RECOVERY_QUEUE_SATURATED);
    }

    return { message: FORGOT_PASSWORD_RESPONSE_MESSAGE };
  }

  private async processRecovery(email: string): Promise<void> {
    const issued = await this.db.transaction((tx) => this.issueIfEligible(tx, email));

    if (issued) {
      await this.deliverRecoveryMail(issued);
    }
  }

  private async enforceEmailThrottle(email: string): Promise<void> {
    const key = `${EMAIL_THROTTLE_KEY_PREFIX}${hashOpaqueToken(email)}`;
    const { isBlocked } = await this.throttlerStorage.increment(
      key,
      FORGOT_PASSWORD_EMAIL_THROTTLE_TTL_MS,
      FORGOT_PASSWORD_EMAIL_THROTTLE_LIMIT,
      FORGOT_PASSWORD_EMAIL_THROTTLE_TTL_MS,
      DEFAULT_THROTTLER_NAME,
    );

    if (isBlocked) {
      throw new ThrottlerException(THROTTLE_ERROR_MESSAGE);
    }
  }

  private async issueIfEligible(tx: Transaction, email: string): Promise<IssuedRecovery | null> {
    const [row] = await tx
      .select({ user: users, roleName: roles.name })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.roleId))
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(SINGLE_ROW_LIMIT)
      .for(ROW_LOCK_NO_KEY_UPDATE, { of: users });
    const candidate = row ? { ...row.user, roleName: row.roleName } : undefined;

    if (!isEligibleForRecovery(candidate)) {
      return null;
    }

    const link = await this.passwordLinks.issue(tx, {
      userId: candidate.userId,
      kind: TOKEN_KIND.RECOVERY,
      createdBy: null,
      targetEmail: candidate.email,
    });

    return {
      userId: candidate.userId,
      email: candidate.email,
      firstName: candidate.firstName,
      token: link.token,
      expiresAt: link.expiresAt,
    };
  }

  private async deliverRecoveryMail(issued: IssuedRecovery): Promise<void> {
    const link = buildSetPasswordUrl(
      this.config.getOrThrow<string>(ENV_KEYS.APP_URL),
      issued.token,
    );
    const message = buildPasswordRecoveryMail({
      to: issued.email,
      firstName: issued.firstName,
      link,
      expiresAt: issued.expiresAt,
    });

    try {
      await withBoundedTimeout(
        this.mail.send(message),
        PASSWORD_RECOVERY_SMTP_TIMEOUT_MS,
        () => new MailDeliveryError(TIMEOUT_ERROR_CODE),
      );
    } catch (error) {
      const failure = mailFailureOf(error);

      this.logger.error(`${LOG.RECOVERY_MAIL_FAILED}: user ${issued.userId}, ${failure.message}`);
      await this.failures.record(SERVICE_NAME.MAIL, failure.code, failure.message);
    }
  }
}
