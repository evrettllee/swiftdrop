import type { ConfigService } from '@nestjs/config';
import { ENV_KEYS, NODE_ENV_PRODUCTION } from '@/config/env.constants';
import type { Database } from '@/database/database.module';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import { HEALTH_CHECK_STATE, HEALTH_STATUS } from '../constants/health.constants';
import { HealthService } from './health.service';

function createConfig(nodeEnv: string): ConfigService {
  return {
    get: jest.fn((key: string) => (key === ENV_KEYS.NODE_ENV ? nodeEnv : undefined)),
  } as unknown as ConfigService;
}

describe('HealthService', () => {
  it('should return ok status for liveness', () => {
    const service = new HealthService(
      { execute: jest.fn() } as unknown as Database,
      { isConfigured: () => false, checkHealth: jest.fn() } as unknown as StorageService,
      createConfig('development'),
    );

    expect(service.getLiveness()).toEqual({ status: HEALTH_STATUS.OK });
  });

  it('should return ready with skipped storage outside production when storage is unconfigured', async () => {
    const db = { execute: jest.fn().mockResolvedValue(undefined) } as unknown as Database;
    const storage = {
      isConfigured: () => false,
      checkHealth: jest.fn(),
    } as unknown as StorageService;
    const service = new HealthService(db, storage, createConfig('development'));

    await expect(service.getReadiness()).resolves.toEqual({
      status: HEALTH_STATUS.OK,
      checks: { database: HEALTH_CHECK_STATE.UP, storage: HEALTH_CHECK_STATE.SKIPPED },
    });
  });

  it('should return error when storage is unconfigured in production', async () => {
    const db = { execute: jest.fn().mockResolvedValue(undefined) } as unknown as Database;
    const storage = {
      isConfigured: () => false,
      checkHealth: jest.fn(),
    } as unknown as StorageService;
    const service = new HealthService(db, storage, createConfig(NODE_ENV_PRODUCTION));

    await expect(service.getReadiness()).resolves.toEqual({
      status: HEALTH_STATUS.ERROR,
      checks: { database: HEALTH_CHECK_STATE.UP, storage: HEALTH_CHECK_STATE.DOWN },
    });
  });

  it('should return ok when both database and configured storage are healthy', async () => {
    const db = { execute: jest.fn().mockResolvedValue(undefined) } as unknown as Database;
    const storage = {
      isConfigured: () => true,
      checkHealth: jest.fn().mockResolvedValue(true),
    } as unknown as StorageService;
    const service = new HealthService(db, storage, createConfig(NODE_ENV_PRODUCTION));

    await expect(service.getReadiness()).resolves.toEqual({
      status: HEALTH_STATUS.OK,
      checks: { database: HEALTH_CHECK_STATE.UP, storage: HEALTH_CHECK_STATE.UP },
    });
  });

  it('should report down dependencies cleanly without exposing internal error details', async () => {
    const db = {
      execute: jest.fn().mockRejectedValue(new Error('postgresql://secret@db:5432/prod failed')),
    } as unknown as Database;
    const storage = {
      isConfigured: () => true,
      checkHealth: jest.fn().mockResolvedValue(false),
    } as unknown as StorageService;
    const service = new HealthService(db, storage, createConfig(NODE_ENV_PRODUCTION));

    await expect(service.getReadiness()).resolves.toEqual({
      status: HEALTH_STATUS.ERROR,
      checks: { database: HEALTH_CHECK_STATE.DOWN, storage: HEALTH_CHECK_STATE.DOWN },
    });
  });
});
