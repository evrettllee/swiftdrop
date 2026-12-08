import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { describeError } from '@/common/utils/describe-error';
import { ENV_KEYS } from '@/config/env.constants';
import * as schema from './schema';
import {
  DB_CASING,
  DB_CONNECTION_OPTIONS,
  DB_PING_QUERY,
  DB_POOL_MAX,
  DRIZZLE,
  PG_POOL,
} from './database.constants';

const DB_LOG_CONTEXT = 'Database';
const DB_CONNECTED_LOG = 'Connected to PostgreSQL';
const DB_POOL_ERROR_PREFIX = 'PostgreSQL pool error';

export type Database = NodePgDatabase<typeof schema>;
// The handle a callback of db.transaction gets.
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export function attachPoolErrorListener(
  pool: Pool,
  logger: Pick<Logger, 'error'> = new Logger(DB_LOG_CONTEXT),
): Pool {
  pool.on('error', (error: Error) => {
    logger.error(`${DB_POOL_ERROR_PREFIX}: ${describeError(error)}`);
  });

  return pool;
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: async (config: ConfigService): Promise<Pool> => {
        const pool = new Pool({
          connectionString: config.getOrThrow<string>(ENV_KEYS.DATABASE_URL),
          options: DB_CONNECTION_OPTIONS,
          max: DB_POOL_MAX,
        });
        attachPoolErrorListener(pool);
        await pool.query(DB_PING_QUERY);
        Logger.log(DB_CONNECTED_LOG, DB_LOG_CONTEXT);
        return pool;
      },
    },
    {
      provide: DRIZZLE,
      inject: [PG_POOL],
      useFactory: (pool: Pool): Database => drizzle({ client: pool, schema, casing: DB_CASING }),
    },
  ],
  exports: [DRIZZLE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown() {
    await this.pool.end();
  }
}
