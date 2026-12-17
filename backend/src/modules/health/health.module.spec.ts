import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import { HealthController } from './controllers/health.controller';
import { HealthModule } from './health.module';
import { HealthService } from './services/health.service';
import { HEALTH_CHECK_STATE, HEALTH_STATUS } from './constants/health.constants';

@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE,
      useValue: { execute: jest.fn().mockResolvedValue(undefined) },
    },
    {
      provide: ConfigService,
      useValue: {
        get: jest.fn((key: string) => (key === ENV_KEYS.NODE_ENV ? 'development' : undefined)),
      },
    },
  ],
  exports: [DRIZZLE, ConfigService],
})
class TestDatabaseAndConfigModule {}

describe('HealthModule wiring', () => {
  it('should resolve HealthController and HealthService with real StorageModule import', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TestDatabaseAndConfigModule, HealthModule],
    }).compile();

    try {
      const controller = moduleRef.get(HealthController);
      const service = moduleRef.get(HealthService);

      expect(controller).toBeInstanceOf(HealthController);
      expect(service).toBeInstanceOf(HealthService);
      expect(controller.getHealth()).toEqual({ status: HEALTH_STATUS.OK });
      await expect(controller.getReadiness()).resolves.toEqual({
        status: HEALTH_STATUS.OK,
        checks: { database: HEALTH_CHECK_STATE.UP, storage: HEALTH_CHECK_STATE.SKIPPED },
      });
    } finally {
      await moduleRef.close();
    }
  });
});
