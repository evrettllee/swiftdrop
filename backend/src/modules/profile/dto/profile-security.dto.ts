import { z } from 'zod';
import { PASSWORD_MAX_LENGTH } from '@/modules/auth/constants/validation.constants';
import { passwordSchema } from '@/modules/auth/schemas/auth-fields.schema';
import { PROFILE_MESSAGES } from '../constants/profile.constants';

const currentPasswordSchema = z
  .string({ error: PROFILE_MESSAGES.CURRENT_PASSWORD_REQUIRED })
  .min(1, PROFILE_MESSAGES.CURRENT_PASSWORD_REQUIRED)
  .max(PASSWORD_MAX_LENGTH, PROFILE_MESSAGES.CURRENT_PASSWORD_INVALID);

export const changePasswordSchema = z.strictObject({
  currentPassword: currentPasswordSchema,
  newPassword: passwordSchema,
});

export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

export const endOtherSessionsSchema = z.strictObject({
  currentPassword: currentPasswordSchema.optional(),
});

export type EndOtherSessionsDto = z.infer<typeof endOtherSessionsSchema>;
