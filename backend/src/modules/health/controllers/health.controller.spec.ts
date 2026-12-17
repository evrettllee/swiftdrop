import { ServiceUnavailableException } from '@nestjs/common';
import { HEALTH_CHECK_STATE, HEALTH_STATUS } from '../constants/health.constants';
import type { HealthService } from '../services/health.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('should return liveness status', () => {
    const health = {
      getLiveness: jest.fn().mockReturnValue({ status: HEALTH_STATUS.OK }),
      getReadiness: jest.fn(),
    } as unknown as HealthService;
    const controller = new HealthController(health);

    expect(controller.getHealth()).toEqual({ status: HEALTH_STATUS.OK });
  });

  it('should return 200 readiness payload when checks succeed', async () => {
    const payload = {
      status: HEALTH_STATUS.OK,
      checks: { database: HEALTH_CHECK_STATE.UP, storage: HEALTH_CHECK_STATE.UP },
    };
    const health = {
      getLiveness: jest.fn(),
      getReadiness: jest.fn().mockResolvedValue(payload),
    } as unknown as HealthService;
    const controller = new HealthController(health);

    await expect(controller.getReadiness()).resolves.toEqual(payload);
  });

  it('should throw ServiceUnavailableException with sanitized status when dependencies are down', async () => {
    const payload = {
      status: HEALTH_STATUS.ERROR,
      checks: { database: HEALTH_CHECK_STATE.DOWN, storage: HEALTH_CHECK_STATE.UP },
    };
    const health = {
      getLiveness: jest.fn(),
      getReadiness: jest.fn().mockResolvedValue(payload),
    } as unknown as HealthService;
    const controller = new HealthController(health);

    await expect(controller.getReadiness()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
