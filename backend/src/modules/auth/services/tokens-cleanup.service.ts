import { Inject, Injectable, Logger } from '@nestjs/common';
import { lt } from 'drizzle-orm';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { emailVerificationTokens, passwordResetTokens, refreshTokens } from '@/database/schema';

@Injectable()
export class TokensCleanupService {
  private readonly logger = new Logger(TokensCleanupService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  // Revoked but unexpired tokens are kept: they are needed to detect token reuse.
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

    this.logger.log(
      `Deleted ${deletedRefresh.length} expired refresh tokens, ${deletedPasswordLinks.length} expired password links, ${deletedVerifications.length} expired email verifications`,
    );
  }
}
