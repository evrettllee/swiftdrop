import { ThrottlerException, type ThrottlerStorage } from '@nestjs/throttler';
import { DEFAULT_THROTTLER_NAME, THROTTLE_ERROR_MESSAGE } from '@/common/constants/http.constants';
import { hashOpaqueToken } from './opaque-token';

export type EmailThrottleConfig = {
  keyPrefix: string;
  ttlMs: number;
  limit: number;
};

export async function enforceEmailThrottle(
  storage: ThrottlerStorage,
  email: string,
  config: EmailThrottleConfig,
): Promise<void> {
  const key = `${config.keyPrefix}${hashOpaqueToken(email.trim().toLowerCase())}`;
  const { isBlocked } = await storage.increment(
    key,
    config.ttlMs,
    config.limit,
    config.ttlMs,
    DEFAULT_THROTTLER_NAME,
  );

  if (isBlocked) {
    throw new ThrottlerException(THROTTLE_ERROR_MESSAGE);
  }
}
