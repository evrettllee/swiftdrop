import { setTimeout as delay } from 'node:timers/promises';
import { ThrottlerException, ThrottlerStorageService } from '@nestjs/throttler';
import { enforceEmailThrottle } from './email-throttle';

describe('enforceEmailThrottle', () => {
  it('should block above limit, normalize case, isolate prefixes, and recover after TTL expires', async () => {
    const storage = new ThrottlerStorageService();
    const config = { keyPrefix: 'login:email:', ttlMs: 60, limit: 2 };
    const otherConfig = { keyPrefix: 'forgot-password:email:', ttlMs: 60, limit: 1 };

    try {
      await enforceEmailThrottle(storage, 'User@Example.COM', config);
      await enforceEmailThrottle(storage, 'user@example.com', config);
      await expect(enforceEmailThrottle(storage, 'USER@example.com', config)).rejects.toThrow(
        ThrottlerException,
      );

      await expect(
        enforceEmailThrottle(storage, 'user@example.com', otherConfig),
      ).resolves.toBeUndefined();

      await delay(90);
      await expect(
        enforceEmailThrottle(storage, 'user@example.com', config),
      ).resolves.toBeUndefined();
    } finally {
      storage.onApplicationShutdown();
    }
  });
});
