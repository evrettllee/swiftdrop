import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Response } from 'express';
import type { Transaction } from '@/database/database.module';
import { oauthLinkRequests } from '@/database/schema';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { UsersService } from '@/modules/users/services/users.service';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_LOG_MESSAGES as LOG,
  OAUTH_LINK_MESSAGES,
} from '../constants/oauth-link.constants';
import type { AuthResult } from '../types/auth.types';
import { buildLinkUnauthorized } from '../utils/oauth-link-cookie';
import {
  insertOAuthAccountAndNotifyInTx,
  type OAuthLinkRequestRow,
} from '../utils/oauth-link-transactions';
import { AuthCookiesService } from './auth-cookies.service';
import { TokensService } from './tokens.service';

export type LinkOutcome =
  | { ok: true; authResult: AuthResult; notifications: PublishedNotification[] }
  | { ok: false; code: string; attemptsLeft: number };

@Injectable()
export class OAuthLinkCompletionService {
  private readonly logger = new Logger(OAuthLinkCompletionService.name);

  constructor(
    @Inject(UsersService) private readonly usersService: UsersService,
    private readonly tokensService: TokensService,
    private readonly authCookies: AuthCookiesService,
    private readonly notifications: NotificationsService,
  ) {}

  async completeInTx(
    tx: Transaction,
    row: OAuthLinkRequestRow,
    user: UserWithRole,
  ): Promise<LinkOutcome> {
    await tx
      .update(oauthLinkRequests)
      .set({ consumedAt: new Date() })
      .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
    const notifications = await insertOAuthAccountAndNotifyInTx(tx, this.notifications, {
      userId: user.userId,
      provider: row.provider,
      providerUserId: row.providerUserId,
      eventKeySuffix: row.linkRequestId,
    });
    return {
      ok: true,
      authResult: await this.tokensService.issueSessionTokens(user, user.roleName, tx),
      notifications,
    };
  }

  async finalize(response: Response, outcome: LinkOutcome): Promise<AuthResult> {
    if (!outcome.ok) {
      if (outcome.code === OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS) {
        this.authCookies.clearOAuthLinkPending(response);
        throw buildLinkUnauthorized(outcome.code, OAUTH_LINK_MESSAGES.TOO_MANY_ATTEMPTS);
      }
      throw new BadRequestException({
        code: outcome.code,
        message: OAUTH_LINK_MESSAGES.INVALID_OTP(outcome.attemptsLeft),
      });
    }
    await this.usersService.markSignedIn(outcome.authResult.user.userId);
    this.authCookies.clearOAuthLinkPending(response);
    this.notifications.publish(outcome.notifications);
    this.logger.log(`${LOG.PENDING_COMPLETED}: user ${outcome.authResult.user.userId}`);
    return outcome.authResult;
  }
}
