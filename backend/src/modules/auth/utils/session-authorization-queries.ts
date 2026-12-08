import { and, eq, isNull, sql } from 'drizzle-orm';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import type { Database, Transaction } from '@/database/database.module';
import { emailVerificationTokens, reauthTokens, users } from '@/database/schema';

export async function invalidateReauthTokensForSession(
  executor: Database | Transaction,
  userId: number,
  sessionHash: string,
  now: Date,
): Promise<void> {
  await executor
    .update(reauthTokens)
    .set({ consumedAt: sql`coalesce(${reauthTokens.consumedAt}, ${now})` })
    .where(
      and(
        eq(reauthTokens.userId, userId),
        eq(reauthTokens.sessionHash, sessionHash),
        isNull(reauthTokens.consumedAt),
      ),
    );
}

export async function invalidateSessionAuthorizations(
  executor: Database | Transaction,
  userId: number,
  now: Date,
): Promise<void> {
  await executor
    .update(reauthTokens)
    .set({ consumedAt: sql`coalesce(${reauthTokens.consumedAt}, ${now})` })
    .where(and(eq(reauthTokens.userId, userId), isNull(reauthTokens.consumedAt)));

  await executor
    .update(emailVerificationTokens)
    .set({ usedAt: sql`coalesce(${emailVerificationTokens.usedAt}, ${now})` })
    .where(
      and(
        eq(emailVerificationTokens.userId, userId),
        eq(emailVerificationTokens.purpose, EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL),
        isNull(emailVerificationTokens.usedAt),
      ),
    );
}

export async function advanceSessionsValidAfter(
  executor: Database | Transaction,
  userId: number,
): Promise<Date | null> {
  const [updated] = await executor
    .update(users)
    .set({
      sessionsValidAfter: sql`GREATEST(date_trunc('second', clock_timestamp()), COALESCE(date_trunc('second', ${users.sessionsValidAfter}), '-infinity'::timestamptz)) + interval '1 second'`,
    })
    .where(eq(users.userId, userId))
    .returning({ sessionsValidAfter: users.sessionsValidAfter });

  return updated?.sessionsValidAfter ?? null;
}
