import { z } from 'zod';
import {
  API_ERROR_MESSAGES,
  ApiError,
  HTTP_STATUS,
  NETWORK_ERROR_STATUS,
  SERVER_ERROR_STATUS_MIN,
} from '@/shared/api';
import { MS_PER_SECOND } from '@/shared/config';
import {
  ATTEMPTS_EXHAUSTED_PREFIX,
  EMAIL_OTP_LENGTH,
  EMAIL_VERIFICATION_TEXTS,
  RESEND_COOLDOWN_PREFIX,
} from '../config/verification';

const OTP_PATTERN = new RegExp(`^\\d{${EMAIL_OTP_LENGTH}}$`);

export const emailOtpSchema = z
  .string()
  .regex(OTP_PATTERN, EMAIL_VERIFICATION_TEXTS.OTP_INVALID_FORMAT);

export const EMAIL_CONFIRM_FAILURE = {
  WRONG_CODE: 'wrongCode',
  LOCKED: 'locked',
  EXPIRED: 'expired',
  ALREADY_VERIFIED: 'alreadyVerified',
  THROTTLED: 'throttled',
  OTHER: 'other',
} as const;

export type EmailConfirmFailureKind =
  (typeof EMAIL_CONFIRM_FAILURE)[keyof typeof EMAIL_CONFIRM_FAILURE];

export type ConfirmFailure = {
  kind: EmailConfirmFailureKind;
  message: string;
};

export type ResendFailure = {
  isCooldownActive: boolean;
  isAlreadyVerified: boolean;
  message: string;
};

export function getCooldownSeconds(cooldownUntilMs: number | null, nowMs: number): number {
  if (cooldownUntilMs === null || cooldownUntilMs <= nowMs) {
    return 0;
  }

  return Math.ceil((cooldownUntilMs - nowMs) / MS_PER_SECOND);
}

function isNetworkOrServerError(failure: unknown): { isHandled: boolean; message: string } {
  if (!(failure instanceof ApiError) || failure.status >= SERVER_ERROR_STATUS_MIN) {
    return { isHandled: true, message: API_ERROR_MESSAGES.GENERIC };
  }

  if (failure.status === NETWORK_ERROR_STATUS) {
    return { isHandled: true, message: API_ERROR_MESSAGES.NETWORK };
  }

  return { isHandled: false, message: failure.message };
}

export function readConfirmFailure(failure: unknown): ConfirmFailure {
  const fallback = isNetworkOrServerError(failure);
  if (fallback.isHandled || !(failure instanceof ApiError)) {
    return { kind: EMAIL_CONFIRM_FAILURE.OTHER, message: fallback.message };
  }

  if (failure.status === HTTP_STATUS.UNPROCESSABLE_CONTENT) {
    return { kind: EMAIL_CONFIRM_FAILURE.WRONG_CODE, message: failure.message };
  }

  if (failure.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
    const isLocked = failure.message.startsWith(ATTEMPTS_EXHAUSTED_PREFIX);

    return {
      kind: isLocked ? EMAIL_CONFIRM_FAILURE.LOCKED : EMAIL_CONFIRM_FAILURE.THROTTLED,
      message: failure.message,
    };
  }

  if (failure.status === HTTP_STATUS.BAD_REQUEST) {
    return { kind: EMAIL_CONFIRM_FAILURE.EXPIRED, message: failure.message };
  }

  if (failure.status === HTTP_STATUS.CONFLICT) {
    return { kind: EMAIL_CONFIRM_FAILURE.ALREADY_VERIFIED, message: failure.message };
  }

  return { kind: EMAIL_CONFIRM_FAILURE.OTHER, message: failure.message };
}

export function readResendFailure(failure: unknown): ResendFailure {
  const fallback = isNetworkOrServerError(failure);
  if (fallback.isHandled || !(failure instanceof ApiError)) {
    return { isCooldownActive: false, isAlreadyVerified: false, message: fallback.message };
  }

  return {
    isCooldownActive:
      failure.status === HTTP_STATUS.TOO_MANY_REQUESTS &&
      failure.message.startsWith(RESEND_COOLDOWN_PREFIX),
    isAlreadyVerified: failure.status === HTTP_STATUS.CONFLICT,
    message: failure.message,
  };
}
