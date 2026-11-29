import { ForbiddenException } from '@nestjs/common';
import type { ReauthOperation } from '@/common/enums/reauth-operation.enum';
import type { Transaction } from '@/database/database.module';
import type { PasswordService } from '@/modules/auth/services/password.service';
import type { ReauthService } from '@/modules/auth/services/reauth.service';
import type { AuthenticatedRequest } from '@/modules/auth/types/auth.types';
import { PROFILE_MESSAGES } from '../constants/profile.constants';
import type { ProfileUserRecord } from '../types/profile.types';

export async function verifyRecentIdentityInTx(
  tx: Transaction,
  deps: { passwordService: PasswordService; reauthService: ReauthService },
  user: ProfileUserRecord,
  input: {
    currentPassword?: string;
    request: AuthenticatedRequest;
    operation: ReauthOperation;
    targetEmail?: string;
  },
): Promise<boolean> {
  if (user.passwordHash !== null) {
    if (!input.currentPassword) {
      throw new ForbiddenException(PROFILE_MESSAGES.CURRENT_PASSWORD_REQUIRED);
    }

    const isValid = await deps.passwordService.verify(user.passwordHash, input.currentPassword);
    if (!isValid) {
      throw new ForbiddenException(PROFILE_MESSAGES.CURRENT_PASSWORD_INVALID);
    }

    return false;
  }

  const consumed = await deps.reauthService.consumeGrantInTx(tx, {
    userId: user.userId,
    sourceEmail: user.email,
    request: input.request,
    operation: input.operation,
    targetEmail: input.targetEmail,
  });
  if (!consumed) {
    throw new ForbiddenException(PROFILE_MESSAGES.REAUTH_REQUIRED);
  }

  return true;
}
