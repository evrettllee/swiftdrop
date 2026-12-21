import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  SINGLE_ROW_LIMIT,
  USER_OAUTH_ACCOUNTS_PROVIDER_USER_UNIQUE,
} from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { userOauthAccounts } from '@/database/schema';
import { USERS_CONSTRAINTS } from '@/modules/users/constants/users.constants';
import { UsersService } from '@/modules/users/services/users.service';
import type { UserWithRole } from '@/modules/users/types/users.types';
import { AUTH_ERROR_MESSAGES } from '../constants/access.constants';
import { OAUTH_ERROR_MESSAGES } from '../constants/oauth.constants';
import { InvitePendingException } from '../errors/invite-pending.exception';
import type { OAuthProfile } from '../types/auth.types';
import { isInvitedStaff } from '../utils/invited-staff';
import { EmailVerificationService } from './email-verification.service';

export type OAuthLoginAttempt =
  { kind: 'authenticated'; user: UserWithRole } | { kind: 'pending_link'; user: UserWithRole };

@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly usersService: UsersService,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  async resolveUser(profile: OAuthProfile): Promise<UserWithRole> {
    const attempt = await this.resolveLoginAttempt(profile);
    if (attempt.kind === 'pending_link')
      throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.EXISTING_ACCOUNT_SIGN_IN);
    return attempt.user;
  }

  async resolveLoginAttempt(profile: OAuthProfile): Promise<OAuthLoginAttempt> {
    const linked = await this.findLinkedAccountUser(profile);
    if (linked) {
      if (linked.deletedAt !== null)
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.LOGIN_FAILED);
      this.ensureEligible(linked);
      return { kind: 'authenticated', user: linked };
    }
    const existingUser = await this.usersService.findByEmail(profile.email);
    if (existingUser) {
      this.ensureEligible(existingUser);
      if (
        existingUser.roleName !== ROLE.CLIENT ||
        (await this.hasProviderLinked(existingUser.userId, profile.provider))
      ) {
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.EXISTING_ACCOUNT_SIGN_IN);
      }
      return { kind: 'pending_link', user: existingUser };
    }
    return { kind: 'authenticated', user: await this.registerNewClient(profile) };
  }

  private ensureEligible(user: UserWithRole): void {
    if (isInvitedStaff(user)) {
      this.logger.warn(`OAuth sign-in of invited user ${user.userId} refused`);
      throw new InvitePendingException();
    }
    if (user.isBlocked) throw new ForbiddenException(AUTH_ERROR_MESSAGES.ACCOUNT_BLOCKED);
  }

  private async findLinkedAccountUser(profile: OAuthProfile): Promise<UserWithRole | null> {
    const [account] = await this.db
      .select({ userId: userOauthAccounts.userId })
      .from(userOauthAccounts)
      .where(
        and(
          eq(userOauthAccounts.provider, profile.provider),
          eq(userOauthAccounts.providerUserId, profile.providerUserId),
        ),
      )
      .limit(SINGLE_ROW_LIMIT);
    return account ? this.usersService.findAnyById(account.userId) : null;
  }

  private async hasProviderLinked(userId: number, provider: OAuthProvider): Promise<boolean> {
    const [row] = await this.db
      .select({ oauthId: userOauthAccounts.oauthId })
      .from(userOauthAccounts)
      .where(and(eq(userOauthAccounts.userId, userId), eq(userOauthAccounts.provider, provider)))
      .limit(SINGLE_ROW_LIMIT);
    return row !== undefined;
  }

  private async registerNewClient(profile: OAuthProfile): Promise<UserWithRole> {
    try {
      const outcome = await this.db.transaction((tx) => this.createClientInTx(tx, profile));
      if (outcome.verification) {
        const { userId, email, firstName } = outcome.user;
        await this.emailVerification.deliverBestEffort(
          { userId, email, firstName },
          outcome.verification,
        );
      }
      return outcome.user;
    } catch (error) {
      const constraint = getUniqueViolationConstraint(error);
      if (constraint === USER_OAUTH_ACCOUNTS_PROVIDER_USER_UNIQUE) {
        this.logger.warn(`OAuth account of ${profile.provider} is linked to another account`);
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.LOGIN_FAILED);
      }
      if (error instanceof ConflictException || constraint === USERS_CONSTRAINTS.EMAIL_UNIQUE) {
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.EXISTING_ACCOUNT_SIGN_IN);
      }
      throw error;
    }
  }

  private async createClientInTx(tx: Transaction, profile: OAuthProfile) {
    const existingUser = await this.usersService.lockActiveByEmail(profile.email, tx);
    if (existingUser) {
      this.ensureEligible(existingUser);
      throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.EXISTING_ACCOUNT_SIGN_IN);
    }
    const input = {
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email,
      phone: null,
      passwordHash: null,
      emailVerifiedAt: profile.emailVerified ? new Date() : null,
      roleName: ROLE.CLIENT,
    };
    const user: UserWithRole = {
      ...(await this.usersService.create(input, tx)),
      roleName: ROLE.CLIENT,
    };
    await tx
      .insert(userOauthAccounts)
      .values({
        userId: user.userId,
        provider: profile.provider,
        providerUserId: profile.providerUserId,
      });
    return {
      user,
      verification: profile.emailVerified
        ? null
        : await this.emailVerification.issue(tx, user.userId, user.email),
    };
  }
}
