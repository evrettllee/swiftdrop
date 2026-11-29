import { eq } from 'drizzle-orm';
import type { Transaction } from '@/database/database.module';
import { users } from '@/database/schema';
import type { PasswordLinksService } from '@/modules/auth/services/password-links.service';
import type { PasswordService } from '@/modules/auth/services/password.service';
import type { TokensService } from '@/modules/auth/services/tokens.service';
import type { ProfileUserRecord } from '../types/profile.types';

export async function applyNewPasswordInTx(
  tx: Transaction,
  deps: {
    passwordService: PasswordService;
    passwordLinks: PasswordLinksService;
    tokensService: TokensService;
  },
  user: ProfileUserRecord,
  rawPassword: string,
): Promise<ProfileUserRecord> {
  const passwordHash = await deps.passwordService.hash(rawPassword);
  const [updated] = await tx
    .update(users)
    .set({ passwordHash })
    .where(eq(users.userId, user.userId))
    .returning();
  await deps.passwordLinks.invalidateAll(tx, user.userId);
  const sessionsValidAfter = await deps.tokensService.endAllSessions(user.userId, tx);

  return { ...updated, roleName: user.roleName, sessionsValidAfter };
}
