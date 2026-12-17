import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import { ENV_KEYS, NODE_ENV_PRODUCTION } from '@/config/env.constants';
import { DB_PING_QUERY, DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { StorageService } from '@/integrations/storage/services/storage.service';
import {
  HEALTH_CHECK_STATE,
  HEALTH_CHECK_TIMEOUT_MS,
  HEALTH_MESSAGES,
  HEALTH_STATUS,
} from '../constants/health.constants';
import type { DependencyState, LivenessResponse, ReadinessResponse } from '../types/health.types';

async function runWithTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(HEALTH_MESSAGES.READINESS_TIMEOUT));
    }, timeoutMs);
  });

  try {
    return await Promise.race([operation, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly isProduction: boolean;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly storage: StorageService,
    config: ConfigService,
  ) {
    this.isProduction = config.get<string>(ENV_KEYS.NODE_ENV) === NODE_ENV_PRODUCTION;
  }

  getLiveness(): LivenessResponse {
    return { status: HEALTH_STATUS.OK };
  }

  async getReadiness(): Promise<ReadinessResponse> {
    const [database, storage] = await Promise.all([this.checkDatabase(), this.checkStorage()]);
    const isHealthy =
      database === HEALTH_CHECK_STATE.UP &&
      (storage === HEALTH_CHECK_STATE.UP || storage === HEALTH_CHECK_STATE.SKIPPED);

    return {
      status: isHealthy ? HEALTH_STATUS.OK : HEALTH_STATUS.ERROR,
      checks: { database, storage },
    };
  }

  private async checkDatabase(): Promise<DependencyState> {
    try {
      await runWithTimeout(this.db.execute(sql.raw(DB_PING_QUERY)), HEALTH_CHECK_TIMEOUT_MS);
      return HEALTH_CHECK_STATE.UP;
    } catch {
      this.logger.warn(HEALTH_MESSAGES.DB_CHECK_FAILED);
      return HEALTH_CHECK_STATE.DOWN;
    }
  }

  private async checkStorage(): Promise<DependencyState> {
    if (!this.storage.isConfigured()) {
      return this.isProduction ? HEALTH_CHECK_STATE.DOWN : HEALTH_CHECK_STATE.SKIPPED;
    }

    const ok = await this.storage.checkHealth(HEALTH_CHECK_TIMEOUT_MS);

    if (!ok) {
      this.logger.warn(HEALTH_MESSAGES.STORAGE_CHECK_FAILED);
    }

    return ok ? HEALTH_CHECK_STATE.UP : HEALTH_CHECK_STATE.DOWN;
  }
}
