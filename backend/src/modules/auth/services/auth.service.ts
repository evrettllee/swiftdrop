import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { UsersService } from '@/modules/users/services/users.service';
import type { UserWithAvatar, UserWithRole } from '@/modules/users/types/users.types';
import { AUTH_ERROR_MESSAGES, LOGIN_EMAIL_THROTTLE } from '../constants/access.constants';
import { PASSWORD_LINK_INVALID_MESSAGE } from '../constants/password-links.constants';
import type { AuthResult, OAuthProfile } from '../types/auth.types';
import type { LoginDto } from '../dto/login.dto';
import type { RegisterDto } from '../dto/register.dto';
import { enforceEmailThrottle } from '../utils/email-throttle';
import { EmailVerificationService } from './email-verification.service';
import { OAuthService } from './oauth.service';
import { isWellFormedLinkToken, PasswordLinksService } from './password-links.service';
import { PasswordService } from './password.service';
import { TokensService } from './tokens.service';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ThrottlerStorage) private readonly throttlerStorage: ThrottlerStorage,
    private readonly usersService: UsersService,
    private readonly passwordService: PasswordService,
    private readonly tokensService: TokensService,
    private readonly oauthService: OAuthService,
    private readonly passwordLinks: PasswordLinksService,
    private readonly emailVerification: EmailVerificationService,
    private readonly realtimeEvents: RealtimeEventsService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResult> {
    const passwordHash = await this.passwordService.hash(dto.password);
    const { user, verification } = await this.db.transaction(async (tx) => {
      const createdUser = await this.usersService.create(
        {
          firstName: dto.firstName,
          lastName: dto.lastName,
          email: dto.email,
          phone: dto.phone,
          passwordHash,
          roleName: ROLE.CLIENT,
        },
        tx,
      );
      const issuedVerification = await this.emailVerification.issue(
        tx,
        createdUser.userId,
        createdUser.email,
      );

      return { user: createdUser, verification: issuedVerification };
    });

    await this.emailVerification.deliverBestEffort(
      { userId: user.userId, email: user.email, firstName: user.firstName },
      verification,
    );

    return this.tokensService.issueSessionTokens(user, ROLE.CLIENT);
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    await enforceEmailThrottle(this.throttlerStorage, dto.email, LOGIN_EMAIL_THROTTLE);

    const user = await this.usersService.findByEmail(dto.email);
    const isPasswordValid = await this.passwordService.verify(
      user?.passwordHash ?? null,
      dto.password,
    );

    if (!user || !isPasswordValid) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_CREDENTIALS);
    }

    this.ensureNotBlocked(user);
    await this.usersService.markSignedIn(user.userId);

    return this.tokensService.issueSessionTokens(user, user.roleName);
  }

  async loginWithOAuth(profile: OAuthProfile): Promise<AuthResult> {
    const user = await this.oauthService.resolveUser(profile);

    return this.issueOAuthSession(user);
  }

  async issueOAuthSession(user: UserWithRole): Promise<AuthResult> {
    this.ensureNotBlocked(user);
    await this.usersService.markSignedIn(user.userId);

    return this.tokensService.issueSessionTokens(user, user.roleName);
  }

  async setPasswordByLink(token: string, password: string): Promise<AuthResult> {
    if (!isWellFormedLinkToken(token)) {
      throw new NotFoundException(PASSWORD_LINK_INVALID_MESSAGE);
    }

    const passwordHash = await this.passwordService.hash(password);
    const user = await this.passwordLinks.setPassword(token, passwordHash);

    if (!user) {
      throw new NotFoundException(PASSWORD_LINK_INVALID_MESSAGE);
    }

    await this.usersService.markSignedIn(user.userId);

    return this.tokensService.issueSessionTokens(user, user.roleName);
  }

  async refresh(refreshToken: string | undefined): Promise<AuthResult> {
    if (!refreshToken) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    const outcome = await this.db.transaction(async (tx) => {
      const ownerId = await this.tokensService.findRefreshTokenUserId(refreshToken, tx);
      const user = ownerId === null ? null : await this.usersService.lockActiveById(ownerId, tx);
      const { owner, revokedAllForUserId } = await this.tokensService.consumeRefreshToken(
        refreshToken,
        tx,
      );

      if (owner === null || !user || user.isBlocked) {
        return { authResult: null, revokedAllForUserId };
      }

      const authResult = await this.tokensService.issueSessionTokens(
        user,
        user.roleName,
        tx,
        owner.sessionId ?? undefined,
      );

      return { authResult, revokedAllForUserId: null };
    });

    if (outcome.revokedAllForUserId !== null) {
      this.realtimeEvents.disconnectUser(outcome.revokedAllForUserId);
    }

    if (!outcome.authResult) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    return outcome.authResult;
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const sessionKey = await this.tokensService.revokeRefreshToken(refreshToken);
    if (sessionKey !== null) this.realtimeEvents.disconnectSession(sessionKey);
  }

  issueFreshSession(
    user: UserWithAvatar,
    role: RoleName,
    executor: Database | Transaction = this.db,
  ): Promise<AuthResult> {
    return this.tokensService.issueSessionTokens(user, role, executor);
  }

  private ensureNotBlocked(user: UserWithRole): void {
    if (user.isBlocked) {
      throw new ForbiddenException(AUTH_ERROR_MESSAGES.ACCOUNT_BLOCKED);
    }
  }
}
