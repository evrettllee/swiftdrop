import { Inject, Injectable, Logger } from '@nestjs/common';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { withLockConflict } from '@/common/database/lock-conflict';
import type { Request, Response } from 'express';
import { UsersService } from '@/modules/users/services/users.service';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_LINK_COOKIE_SEPARATOR,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_LOG_MESSAGES as LOG,
  OAUTH_LINK_MESSAGES,
  OAUTH_LINK_TOKEN_BYTES,
  OAUTH_LINK_TTL_MS,
  type OAuthLinkConfirmationMethod,
} from '../constants/oauth-link.constants';
import type { AuthResult, OAuthProfile } from '../types/auth.types';
import {
  assertValidPendingLinkRow,
  assertVerifiedEmailUser,
  buildLinkBadRequest,
  buildLinkUnauthorized,
  parsePendingLinkCookie,
} from '../utils/oauth-link-cookie';
import {
  consumePendingOAuthLinkByTokenInTx,
  findPendingLinkRow,
  insertPendingOAuthLinkInTx,
  resolveLinkConfirmationMethod,
} from '../utils/oauth-link-queries';
import {
  assertClientEligibleForOAuthLink,
  lockActiveLinkAndUserInTx,
} from '../utils/oauth-link-transactions';
import { generateOpaqueToken, hashOpaqueToken } from '../utils/opaque-token';
import { AuthCookiesService } from './auth-cookies.service';
import { OAuthLinkCompletionService } from './oauth-link-completion.service';

export type PendingOAuthLinkState = {
  provider: OAuthProvider;
  confirmationMethod: OAuthLinkConfirmationMethod;
  expiresAt: string;
};

@Injectable()
export class OAuthLinkService {
  private readonly logger = new Logger(OAuthLinkService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly usersService: UsersService,
    private readonly authCookies: AuthCookiesService,
    private readonly completion: OAuthLinkCompletionService,
  ) {}

  async createPendingLink(
    response: Response,
    user: UserWithRole,
    profile: OAuthProfile,
  ): Promise<void> {
    const token = generateOpaqueToken(OAUTH_LINK_TOKEN_BYTES);
    const binding = generateOpaqueToken(OAUTH_LINK_TOKEN_BYTES);
    const now = new Date();
    const params = {
      tokenHash: hashOpaqueToken(token),
      browserBindingHash: hashOpaqueToken(binding),
      userId: user.userId,
      provider: profile.provider,
      providerUserId: profile.providerUserId,
      sourceEmail: user.email,
      confirmationMethod: resolveLinkConfirmationMethod(user, profile),
      expiresAt: new Date(now.getTime() + OAUTH_LINK_TTL_MS),
    };
    await this.db.transaction((tx) => insertPendingOAuthLinkInTx(tx, params, now));
    this.authCookies.setOAuthLinkPending(
      response,
      `${token}${OAUTH_LINK_COOKIE_SEPARATOR}${binding}`,
    );
    this.logger.log(`${LOG.PENDING_CREATED}: user ${user.userId}, ${profile.provider}`);
  }

  async getPendingState(request: Request): Promise<PendingOAuthLinkState> {
    const creds = parsePendingLinkCookie(this.authCookies.getOAuthLinkPending(request));
    const row = await findPendingLinkRow(this.db, creds.tokenHash);
    const activeRow = assertValidPendingLinkRow(row, creds.browserBindingHash);
    const user = assertClientEligibleForOAuthLink(
      await this.usersService.findAnyById(activeRow.userId),
    );
    if (user.email !== activeRow.sourceEmail)
      throw buildLinkUnauthorized(
        OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED,
        OAUTH_LINK_MESSAGES.PENDING_EXPIRED,
      );
    return {
      provider: activeRow.provider,
      confirmationMethod:
        user.emailVerifiedAt === null
          ? OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST
          : (activeRow.confirmationMethod as OAuthLinkConfirmationMethod),
      expiresAt: activeRow.expiresAt.toISOString(),
    };
  }

  async confirmWithConsent(request: Request, response: Response): Promise<AuthResult> {
    const creds = parsePendingLinkCookie(this.authCookies.getOAuthLinkPending(request));
    const outcome = await withLockConflict(
      () =>
        this.db.transaction(async (tx) => {
          const { row, user } = await lockActiveLinkAndUserInTx(tx, creds, (id, t) =>
            this.usersService.lockActiveById(id, t),
          );
          assertVerifiedEmailUser(user);
          if (row.confirmationMethod !== OAUTH_LINK_CONFIRMATION_METHOD.CONSENT) {
            throw buildLinkBadRequest(
              OAUTH_LINK_ERROR_CODES.METHOD_MISMATCH,
              OAUTH_LINK_MESSAGES.METHOD_MISMATCH,
            );
          }
          return this.completion.completeInTx(tx, row, user);
        }),
      OAUTH_LINK_MESSAGES.PENDING_NOT_FOUND,
    );
    return this.completion.finalize(response, outcome);
  }

  async cancelPendingLink(request: Request, response: Response): Promise<void> {
    const raw = this.authCookies.getOAuthLinkPending(request);
    this.authCookies.clearOAuthLinkPending(response);
    if (!raw) return;
    const creds = parsePendingLinkCookie(raw);
    await this.db.transaction((tx) =>
      consumePendingOAuthLinkByTokenInTx(tx, creds.tokenHash, creds.browserBindingHash),
    );
    this.logger.log(LOG.PENDING_CANCELLED);
  }
}
