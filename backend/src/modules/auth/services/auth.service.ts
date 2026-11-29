import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { UsersService } from '@/modules/users/services/users.service';
import type { User, UserWithRole } from '@/modules/users/types/users.types';
import { AUTH_ERROR_MESSAGES } from '../constants/access.constants';
import { PASSWORD_LINK_INVALID_MESSAGE } from '../constants/password-links.constants';
import { SESSION_ID_BYTES } from '../constants/tokens.constants';
import { toAuthUser } from '../mappers/auth-user.mapper';
import type { AuthResult, OAuthProfile } from '../types/auth.types';
import type { LoginDto } from '../dto/login.dto';
import type { RegisterDto } from '../dto/register.dto';
import { generateOpaqueToken } from '../utils/opaque-token';
import { EmailVerificationService } from './email-verification.service';
import { OAuthService } from './oauth.service';
import { isWellFormedLinkToken, PasswordLinksService } from './password-links.service';
import { PasswordService } from './password.service';
import { TokensService } from './tokens.service';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly usersService: UsersService,
    private readonly passwordService: PasswordService,
    private readonly tokensService: TokensService,
    private readonly oauthService: OAuthService,
    private readonly passwordLinks: PasswordLinksService,
    private readonly emailVerification: EmailVerificationService,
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

    return this.buildAuthResult(user, ROLE.CLIENT);
  }

  async login(dto: LoginDto): Promise<AuthResult> {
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

    return this.buildAuthResult(user, user.roleName);
  }

  async loginWithOAuth(profile: OAuthProfile): Promise<AuthResult> {
    const user = await this.oauthService.resolveUser(profile);

    this.ensureNotBlocked(user);
    await this.usersService.markSignedIn(user.userId);

    return this.buildAuthResult(user, user.roleName);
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

    return this.buildAuthResult(user, user.roleName);
  }

  async refresh(refreshToken: string | undefined): Promise<AuthResult> {
    if (!refreshToken) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    const session = await this.db.transaction(async (tx) => {
      const ownerId = await this.tokensService.findRefreshTokenUserId(refreshToken, tx);
      const user = ownerId === null ? null : await this.usersService.lockActiveById(ownerId, tx);
      const consumed = await this.tokensService.consumeRefreshToken(refreshToken, tx);

      if (consumed === null || !user || user.isBlocked) {
        return null;
      }

      return this.buildAuthResult(user, user.roleName, tx, consumed.sessionId ?? undefined);
    });

    if (!session) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    return session;
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken) {
      await this.tokensService.revokeRefreshToken(refreshToken);
    }
  }

  issueFreshSession(
    user: User,
    role: RoleName,
    executor: Database | Transaction = this.db,
  ): Promise<AuthResult> {
    return this.buildAuthResult(user, role, executor);
  }

  private ensureNotBlocked(user: UserWithRole): void {
    if (user.isBlocked) {
      throw new ForbiddenException(AUTH_ERROR_MESSAGES.ACCOUNT_BLOCKED);
    }
  }

  private async buildAuthResult(
    user: User,
    role: RoleName,
    executor: Database | Transaction = this.db,
    existingSessionId?: string,
  ): Promise<AuthResult> {
    const sid = existingSessionId ?? generateOpaqueToken(SESSION_ID_BYTES);
    const accessToken = await this.tokensService.signAccessToken(
      {
        sub: String(user.userId),
        role,
        sid,
      },
      user.sessionsValidAfter,
    );
    const refreshToken = await this.tokensService.createRefreshToken(user.userId, executor, sid);

    return { user: toAuthUser(user, role), accessToken, refreshToken };
  }
}
