import { and, eq, isNull, sql } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import type { Database, Transaction } from '@/database/database.module';
import { oauthLinkRequests } from '@/database/schema';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  OAUTH_LINK_ADVISORY_LOCK_NAMESPACE,
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_MAX_ATTEMPTS,
  OAUTH_LINK_RESEND_COOLDOWN_MS,
  type OAuthLinkConfirmationMethod,
} from '../constants/oauth-link.constants';
import {
  invalidateUserOAuthLinkRequests,
  lockOAuthLinkRequestByTokenHash,
  type OAuthLinkRequestRow,
} from './oauth-link-transactions';

export async function findPendingLinkRow(
  db: Database,
  tokenHash: string,
): Promise<OAuthLinkRequestRow | null> {
  const [row] = await db
    .select()
    .from(oauthLinkRequests)
    .where(eq(oauthLinkRequests.tokenHash, tokenHash))
    .limit(SINGLE_ROW_LIMIT);
  return row ?? null;
}

export async function findPendingLinkSourceEmail(
  db: Database,
  tokenHash: string,
): Promise<string | null> {
  const [row] = await db
    .select({ sourceEmail: oauthLinkRequests.sourceEmail })
    .from(oauthLinkRequests)
    .where(eq(oauthLinkRequests.tokenHash, tokenHash))
    .limit(SINGLE_ROW_LIMIT);
  return row?.sourceEmail ?? null;
}

export function resolveLinkConfirmationMethod(user: UserWithRole): OAuthLinkConfirmationMethod {
  return user.emailVerifiedAt === null
    ? OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST
    : OAUTH_LINK_CONFIRMATION_METHOD.OTP;
}

export function getOtpResendAvailableAt(
  row: Pick<OAuthLinkRequestRow, 'otpSentAt' | 'otpHash' | 'createdAt'>,
): Date | null {
  const lastSentAt = row.otpSentAt ?? (row.otpHash !== null ? row.createdAt : null);
  return lastSentAt === null
    ? null
    : new Date(lastSentAt.getTime() + OAUTH_LINK_RESEND_COOLDOWN_MS);
}

export async function insertPendingOAuthLinkInTx(
  tx: Transaction,
  params: {
    tokenHash: string;
    browserBindingHash: string;
    userId: number;
    provider: OAuthProvider;
    providerUserId: string;
    sourceEmail: string;
    confirmationMethod: OAuthLinkConfirmationMethod;
    expiresAt: Date;
  },
  now = new Date(),
): Promise<OAuthLinkRequestRow> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(${OAUTH_LINK_ADVISORY_LOCK_NAMESPACE}, ${params.userId})`,
  );
  await invalidateUserOAuthLinkRequests(tx, params.userId, now);
  const [inserted] = await tx.insert(oauthLinkRequests).values(params).returning();
  return inserted;
}

export async function consumeLinkRequestByIdInTx(
  executor: Database | Transaction,
  linkRequestId: number,
  now = new Date(),
): Promise<void> {
  await executor
    .update(oauthLinkRequests)
    .set({ consumedAt: now })
    .where(
      and(eq(oauthLinkRequests.linkRequestId, linkRequestId), isNull(oauthLinkRequests.consumedAt)),
    );
}

export async function consumePendingOAuthLinkByTokenInTx(
  tx: Transaction,
  tokenHash: string,
  browserBindingHash: string,
): Promise<void> {
  const row = await lockOAuthLinkRequestByTokenHash(tx, tokenHash);
  if (row && row.consumedAt === null && row.browserBindingHash === browserBindingHash) {
    await tx
      .update(oauthLinkRequests)
      .set({ consumedAt: new Date() })
      .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
  }
}

export async function recordFailedLinkAttemptInTx(
  tx: Transaction,
  row: OAuthLinkRequestRow,
  code: typeof OAUTH_LINK_ERROR_CODES.INVALID_OTP,
): Promise<{ ok: false; code: string; attemptsLeft: number }> {
  const nextAttempts = row.failedAttempts + 1;
  const exhausted = nextAttempts >= OAUTH_LINK_MAX_ATTEMPTS;
  await tx
    .update(oauthLinkRequests)
    .set({ failedAttempts: nextAttempts, ...(exhausted ? { consumedAt: new Date() } : {}) })
    .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
  return {
    ok: false,
    code: exhausted ? OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS : code,
    attemptsLeft: Math.max(0, OAUTH_LINK_MAX_ATTEMPTS - nextAttempts),
  };
}
