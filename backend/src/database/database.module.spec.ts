import { Pool } from 'pg';
import { attachPoolErrorListener } from './database.module';

const TEST_DATABASE_URL = 'postgresql://audit_user:audit_secret@127.0.0.1:5432/swiftdrop_test';
const POOL_ERROR_MESSAGE = 'terminating connection due to administrator command';

describe('attachPoolErrorListener', () => {
  it('should log idle pool errors without throwing an unhandled error event when postgres drops a connection', async () => {
    const pool = new Pool({ connectionString: TEST_DATABASE_URL });
    const logger = { error: jest.fn() };

    try {
      const returnedPool = attachPoolErrorListener(pool, logger);

      expect(returnedPool).toBe(pool);
      expect(() => pool.emit('error', new Error(POOL_ERROR_MESSAGE))).not.toThrow();
      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(logger.error).toHaveBeenCalledWith(`PostgreSQL pool error: ${POOL_ERROR_MESSAGE}`);
      expect(logger.error.mock.calls[0]?.[0]).not.toContain('audit_secret');
    } finally {
      await pool.end();
    }
  });
});
