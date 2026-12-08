import { expect, test } from '@playwright/test';
import { API_ERROR_MESSAGES, ApiError, HTTP_STATUS, NETWORK_ERROR_STATUS } from '@/shared/api';
import { EMAIL_VERIFICATION_TEXTS } from '../config/verification';
import {
  EMAIL_CONFIRM_FAILURE,
  emailOtpSchema,
  getCooldownSeconds,
  readConfirmFailure,
  readResendFailure,
} from './verification-helpers';

test('should accept exactly six digits for email verification code', () => {
  expect(emailOtpSchema.safeParse('123456').success).toBe(true);
  expect(emailOtpSchema.safeParse('12345').success).toBe(false);
  expect(emailOtpSchema.safeParse('12a456').success).toBe(false);
});

test('should calculate remaining cooldown seconds rounded up to zero minimum', () => {
  expect(getCooldownSeconds(null, 10_000)).toBe(0);
  expect(getCooldownSeconds(9_500, 10_000)).toBe(0);
  expect(getCooldownSeconds(10_001, 10_000)).toBe(1);
  expect(getCooldownSeconds(70_000, 10_000)).toBe(60);
  expect(EMAIL_VERIFICATION_TEXTS.formatCooldown(59)).toBe('Повторная отправка через 0:59');
});

test('should classify OTP confirm failures by status and backend exhaustion message', () => {
  expect(
    readConfirmFailure(
      new ApiError(HTTP_STATUS.UNPROCESSABLE_CONTENT, 'Неверный код. Осталось попыток: 3'),
    ),
  ).toEqual({
    kind: EMAIL_CONFIRM_FAILURE.WRONG_CODE,
    message: 'Неверный код. Осталось попыток: 3',
  });

  expect(
    readConfirmFailure(
      new ApiError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        'Превышено количество попыток. Запросите новый код',
      ),
    ),
  ).toEqual({
    kind: EMAIL_CONFIRM_FAILURE.LOCKED,
    message: 'Превышено количество попыток. Запросите новый код',
  });

  expect(
    readConfirmFailure(
      new ApiError(HTTP_STATUS.TOO_MANY_REQUESTS, 'Слишком много запросов, попробуйте позже'),
    ),
  ).toEqual({
    kind: EMAIL_CONFIRM_FAILURE.THROTTLED,
    message: 'Слишком много запросов, попробуйте позже',
  });

  expect(
    readConfirmFailure(
      new ApiError(HTTP_STATUS.BAD_REQUEST, 'Код подтверждения не найден или истёк'),
    ),
  ).toEqual({
    kind: EMAIL_CONFIRM_FAILURE.EXPIRED,
    message: 'Код подтверждения не найден или истёк',
  });

  expect(readConfirmFailure(new ApiError(HTTP_STATUS.CONFLICT, 'Email уже подтверждён'))).toEqual({
    kind: EMAIL_CONFIRM_FAILURE.ALREADY_VERIFIED,
    message: 'Email уже подтверждён',
  });

  expect(readConfirmFailure(new ApiError(NETWORK_ERROR_STATUS, 'offline'))).toEqual({
    kind: EMAIL_CONFIRM_FAILURE.OTHER,
    message: API_ERROR_MESSAGES.NETWORK,
  });

  expect(readConfirmFailure(new ApiError(HTTP_STATUS.SERVICE_UNAVAILABLE, 'boom'))).toEqual({
    kind: EMAIL_CONFIRM_FAILURE.OTHER,
    message: API_ERROR_MESSAGES.GENERIC,
  });
});

test('should classify resend failures for cooldown, conflict and network', () => {
  expect(
    readResendFailure(
      new ApiError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        'Код уже отправлен. Повторите попытку через минуту',
      ),
    ),
  ).toEqual({
    isCooldownActive: true,
    isAlreadyVerified: false,
    message: 'Код уже отправлен. Повторите попытку через минуту',
  });

  expect(readResendFailure(new ApiError(HTTP_STATUS.CONFLICT, 'Email уже подтверждён'))).toEqual({
    isCooldownActive: false,
    isAlreadyVerified: true,
    message: 'Email уже подтверждён',
  });

  expect(readResendFailure(new Error('unexpected'))).toEqual({
    isCooldownActive: false,
    isAlreadyVerified: false,
    message: API_ERROR_MESSAGES.GENERIC,
  });
});
