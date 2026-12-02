import { z } from 'zod';
import { newPasswordSchema, PASSWORD_MESSAGES } from '@/features/password-fields';
import {
  buildEmailSchema,
  buildNameSchema,
  buildPhoneSchema,
  PERSON_VALIDATION_MESSAGES as MESSAGES,
} from '@/shared/lib/person-validation';
import { SECURITY_TEXTS } from '../config/security';

const firstNameSchema = buildNameSchema(
  MESSAGES.FIRST_NAME_REQUIRED,
  MESSAGES.FIRST_NAME_TOO_SHORT,
  MESSAGES.FIRST_NAME_TOO_LONG,
  MESSAGES.FIRST_NAME_INVALID,
);

const lastNameSchema = buildNameSchema(
  MESSAGES.LAST_NAME_REQUIRED,
  MESSAGES.LAST_NAME_TOO_SHORT,
  MESSAGES.LAST_NAME_TOO_LONG,
  MESSAGES.LAST_NAME_INVALID,
);

const requiredPhoneSchema = buildPhoneSchema(MESSAGES.PHONE_REQUIRED, MESSAGES.PHONE_INVALID);

const optionalPhoneSchema = z
  .string()
  .trim()
  .transform((value) => value)
  .superRefine((value, ctx) => {
    if (value === '') {
      return;
    }

    const result = requiredPhoneSchema.safeParse(value);
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({ code: 'custom', message: issue.message });
      }
    }
  });

export const PROFILE_FIELD = {
  FIRST_NAME: 'firstName',
  LAST_NAME: 'lastName',
  PHONE: 'phone',
} as const;

export function buildPersonalInfoSchema(requirePhone: boolean) {
  return z.object({
    [PROFILE_FIELD.FIRST_NAME]: firstNameSchema,
    [PROFILE_FIELD.LAST_NAME]: lastNameSchema,
    [PROFILE_FIELD.PHONE]: requirePhone ? requiredPhoneSchema : optionalPhoneSchema,
  });
}

export const emailAddressSchema = buildEmailSchema(
  MESSAGES.EMAIL_REQUIRED,
  MESSAGES.EMAIL_INVALID,
  MESSAGES.EMAIL_TOO_LONG,
);

export const currentPasswordFieldSchema = z
  .string()
  .min(1, SECURITY_TEXTS.CURRENT_PASSWORD_REQUIRED);

export function buildChangeEmailSchema(currentEmail: string, hasPassword: boolean) {
  const baseSchema = z.object({
    newEmail: emailAddressSchema,
    currentPassword: hasPassword ? currentPasswordFieldSchema : z.string(),
  });

  return baseSchema.refine((data) => data.newEmail !== currentEmail.toLowerCase(), {
    path: ['newEmail'],
    error: SECURITY_TEXTS.EMAIL_SAME_ERROR,
    when: () => true,
  });
}

export const initialPasswordFormSchema = z
  .object({
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, PASSWORD_MESSAGES.CONFIRM_REQUIRED),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    error: PASSWORD_MESSAGES.MISMATCH,
    when: () => true,
  });

export const changePasswordFormSchema = z
  .object({
    currentPassword: currentPasswordFieldSchema,
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, PASSWORD_MESSAGES.CONFIRM_REQUIRED),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    error: PASSWORD_MESSAGES.MISMATCH,
    when: () => true,
  });

export const endSessionsPasswordSchema = z.object({
  currentPassword: currentPasswordFieldSchema,
});
