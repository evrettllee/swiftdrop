import { z } from 'zod';
import { REAUTH_OPERATION, REAUTH_OPERATION_VALUES } from '@/common/enums/reauth-operation.enum';
import { REAUTH_MESSAGES } from '../constants/reauth.constants';
import { emailSchema } from '../schemas/auth-fields.schema';
import { otpCodeSchema } from './confirm-email-verification.dto';

function validateTargetEmailScope(
  value: { operation: string; targetEmail?: string },
  ctx: z.RefinementCtx,
): void {
  if (value.operation === REAUTH_OPERATION.CHANGE_EMAIL && value.targetEmail === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['targetEmail'],
      message: REAUTH_MESSAGES.TARGET_EMAIL_REQUIRED,
    });
  }

  if (value.operation !== REAUTH_OPERATION.CHANGE_EMAIL && value.targetEmail !== undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['targetEmail'],
      message: REAUTH_MESSAGES.TARGET_EMAIL_FORBIDDEN,
    });
  }
}

export const reauthScopeSchema = z
  .strictObject({
    operation: z.enum(REAUTH_OPERATION_VALUES, { error: REAUTH_MESSAGES.OPERATION_INVALID }),
    targetEmail: emailSchema.optional(),
  })
  .superRefine(validateTargetEmailScope);

export const confirmReauthSchema = z
  .strictObject({
    operation: z.enum(REAUTH_OPERATION_VALUES, { error: REAUTH_MESSAGES.OPERATION_INVALID }),
    targetEmail: emailSchema.optional(),
    code: otpCodeSchema,
  })
  .superRefine(validateTargetEmailScope);

export type ReauthScopeDto = z.infer<typeof reauthScopeSchema>;
export type ConfirmReauthDto = z.infer<typeof confirmReauthSchema>;
