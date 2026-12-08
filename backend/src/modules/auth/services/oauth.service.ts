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
import type { IssuedEmailVerification } from '../types/email-verification.types';
import { isInvitedStaff } from '../utils/invited-staff';
import { EmailVerificationService } from './email-verification.service';

@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly usersService: UsersService,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  async resolveUser(profile: OAuthProfile): Promise<UserWithRole> {
    const linked = await this.findLinkedAccountUser(profile);

    if (linked) {
      if (linked.deletedAt !== null) {
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.LOGIN_FAILED);
      }

      this.ensureEligible(linked);

      return linked;
    }

    return this.registerNewClient(profile);
  }

  private ensureEligible(user: UserWithRole): void {
    if (isInvitedStaff(user)) {
      this.logger.warn(`OAuth sign-in of invited user ${user.userId} refused`);
      throw new InvitePendingException();
    }

    if (user.isBlocked) {
      throw new ForbiddenException(AUTH_ERROR_MESSAGES.ACCOUNT_BLOCKED);
    }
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

  private async registerNewClient(profile: OAuthProfile): Promise<UserWithRole> {
    let outcome: { user: UserWithRole; verification: IssuedEmailVerification | null };

    try {
      outcome = await this.db.transaction(async (tx) => {
        const existingUser = await this.usersService.lockActiveByEmail(profile.email, tx);

        if (existingUser) {
          this.ensureEligible(existingUser);
          throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.EXISTING_ACCOUNT_SIGN_IN);
        }

        const user = await this.createClient(profile, tx);
        await this.linkAccount(tx, user.userId, profile);
        const verification = profile.emailVerified
          ? null
          : await this.emailVerification.issue(tx, user.userId, user.email);

        return { user, verification };
      });
    } catch (error) {
      this.throwConflictAsSafeUnauthorized(error, profile);
      throw error;
    }

    if (outcome.verification) {
      await this.emailVerification.deliverBestEffort(
        {
          userId: outcome.user.userId,
          email: outcome.user.email,
          firstName: outcome.user.firstName,
        },
        outcome.verification,
      );
    }

    return outcome.user;
  }

  private throwConflictAsSafeUnauthorized(error: unknown, profile: OAuthProfile): void {
    const constraint = getUniqueViolationConstraint(error);

    if (constraint === USER_OAUTH_ACCOUNTS_PROVIDER_USER_UNIQUE) {
      this.logger.warn(`OAuth account of ${profile.provider} is linked to another account`);
      throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.LOGIN_FAILED);
    }

    if (error instanceof ConflictException || constraint === USERS_CONSTRAINTS.EMAIL_UNIQUE) {
      throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.EXISTING_ACCOUNT_SIGN_IN);
    }
  }

  private async createClient(profile: OAuthProfile, tx: Transaction): Promise<UserWithRole> {
    const createdUser = await this.usersService.create(
      {
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
        phone: null,
        passwordHash: null,
        emailVerifiedAt: profile.emailVerified ? new Date() : null,
        roleName: ROLE.CLIENT,
      },
      tx,
    );

    return { ...createdUser, roleName: ROLE.CLIENT };
  }

  private async linkAccount(tx: Transaction, userId: number, profile: OAuthProfile): Promise<void> {
    await tx.insert(userOauthAccounts).values({
      userId,
      provider: profile.provider,
      providerUserId: profile.providerUserId,
    });
  }
}
