import { Inject, Injectable, Logger } from '@nestjs/common';
import { lt } from 'drizzle-orm';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import {
  emailVerificationTokens,
  oauthLinkRequests,
  passwordResetTokens,
  reauthTokens,
  refreshTokens,
} from '@/database/schema';

@Injectable()
export class TokensCleanupService {
  private readonly logger = new Logger(TokensCleanupService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async deleteExpiredRefreshTokens(): Promise<void> {
    const now = new Date();
    const deletedRefresh = await this.db
      .delete(refreshTokens)
      .where(lt(refreshTokens.expiresAt, now))
      .returning({ tokenId: refreshTokens.tokenId });
    const deletedPasswordLinks = await this.db
      .delete(passwordResetTokens)
      .where(lt(passwordResetTokens.expiresAt, now))
      .returning({ resetTokenId: passwordResetTokens.resetTokenId });
    const deletedVerifications = await this.db
      .delete(emailVerificationTokens)
      .where(lt(emailVerificationTokens.expiresAt, now))
      .returning({ verificationTokenId: emailVerificationTokens.verificationTokenId });
    const deletedReauth = await this.db
      .delete(reauthTokens)
      .where(lt(reauthTokens.expiresAt, now))
      .returning({ reauthTokenId: reauthTokens.reauthTokenId });
    const deletedOAuthLinks = await this.db
      .delete(oauthLinkRequests)
      .where(lt(oauthLinkRequests.expiresAt, now))
      .returning({ linkRequestId: oauthLinkRequests.linkRequestId });

    this.logger.log(
      `Deleted ${deletedRefresh.length} expired refresh tokens, ${deletedPasswordLinks.length} expired password links, ${deletedVerifications.length} expired email verifications, ${deletedReauth.length} expired reauth tokens, ${deletedOAuthLinks.length} expired OAuth link requests`,
    );
  }
}
