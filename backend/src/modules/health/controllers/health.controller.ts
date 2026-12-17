import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '@/modules/auth/decorators/public.decorator';
import { HEALTH_ROUTES, HEALTH_STATUS } from '../constants/health.constants';
import { HealthService } from '../services/health.service';
import type { LivenessResponse, ReadinessResponse } from '../types/health.types';

@Public()
@SkipThrottle()
@Controller(HEALTH_ROUTES.BASE)
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get(HEALTH_ROUTES.LIVE)
  getHealth(): LivenessResponse {
    return this.health.getLiveness();
  }

  @Get(HEALTH_ROUTES.READY)
  async getReadiness(): Promise<ReadinessResponse> {
    const result = await this.health.getReadiness();

    if (result.status !== HEALTH_STATUS.OK) {
      throw new ServiceUnavailableException(result);
    }

    return result;
  }
}
