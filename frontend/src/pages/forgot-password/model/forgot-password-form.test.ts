import { expect, test } from '@playwright/test';
import { API_ERROR_MESSAGES, ApiError, HTTP_STATUS, NETWORK_ERROR_STATUS } from '@/shared/api';
import { forgotPasswordFormSchema, readForgotPasswordError } from './forgot-password-form';

test('should normalize and validate email in forgot-password form schema', () => {
  const valid = forgotPasswordFormSchema.safeParse({ email: ' User@Example.com ' });
  expect(valid.success).toBe(true);
  if (valid.success) {
    expect(valid.data.email).toBe('user@example.com');
  }

  expect(forgotPasswordFormSchema.safeParse({ email: '' }).success).toBe(false);
  expect(forgotPasswordFormSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
});

test('should map throttle, network and fallback errors without leaking account status', () => {
  expect(
    readForgotPasswordError(new ApiError(HTTP_STATUS.TOO_MANY_REQUESTS, 'Слишком много запросов')),
  ).toBe('Слишком много запросов');

  expect(readForgotPasswordError(new ApiError(NETWORK_ERROR_STATUS, 'offline'))).toBe(
    API_ERROR_MESSAGES.NETWORK,
  );

  expect(
    readForgotPasswordError(new ApiError(HTTP_STATUS.NOT_FOUND, 'Пользователь не найден')),
  ).toBe(API_ERROR_MESSAGES.GENERIC);

  expect(readForgotPasswordError(new Error('unexpected'))).toBe(API_ERROR_MESSAGES.GENERIC);
});
