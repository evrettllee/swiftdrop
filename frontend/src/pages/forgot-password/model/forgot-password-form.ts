import { z } from 'zod';
import { API_ERROR_MESSAGES, ApiError, HTTP_STATUS, NETWORK_ERROR_STATUS } from '@/shared/api';
import { buildEmailSchema } from '@/shared/lib/person-validation';
import { FORGOT_PASSWORD_FIELD } from '../config/forms';
import { FORGOT_PASSWORD_TEXTS } from '../config/texts';

export const forgotPasswordFormSchema = z.object({
  [FORGOT_PASSWORD_FIELD.EMAIL]: buildEmailSchema(
    FORGOT_PASSWORD_TEXTS.EMAIL_REQUIRED,
    FORGOT_PASSWORD_TEXTS.EMAIL_INVALID,
    FORGOT_PASSWORD_TEXTS.EMAIL_TOO_LONG,
  ),
});

export function readForgotPasswordError(failure: unknown): string {
  if (!(failure instanceof ApiError)) {
    return API_ERROR_MESSAGES.GENERIC;
  }

  if (failure.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
    return failure.message;
  }

  if (failure.status === NETWORK_ERROR_STATUS) {
    return API_ERROR_MESSAGES.NETWORK;
  }

  return API_ERROR_MESSAGES.GENERIC;
}
