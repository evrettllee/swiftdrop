import { DatabaseError } from 'pg';
import {
  PG_DEADLOCK_DETECTED_CODE,
  PG_LOCK_NOT_AVAILABLE_CODE,
  PG_UNIQUE_VIOLATION_CODE,
} from '@/common/constants/database.constants';

// The Postgres error somewhere in the chain of causes (the query builder wraps the driver error).
function findDatabaseError(error: unknown, code: string): DatabaseError | null {
  let current: unknown = error;
  let found: DatabaseError | null = null;

  while (current instanceof Error && found === null) {
    if (current instanceof DatabaseError && current.code === code) {
      found = current;
    }
    current = current.cause;
  }

  return found;
}

export function getUniqueViolationConstraint(error: unknown): string | null {
  return findDatabaseError(error, PG_UNIQUE_VIOLATION_CODE)?.constraint ?? null;
}

// A statement waited for a row lock longer than lock_timeout (DB_LOCK_TIMEOUT_MS) allows.
export function isLockTimeout(error: unknown): boolean {
  return findDatabaseError(error, PG_LOCK_NOT_AVAILABLE_CODE) !== null;
}

export function isDeadlock(error: unknown): boolean {
  return findDatabaseError(error, PG_DEADLOCK_DETECTED_CODE) !== null;
}

const AMBIGUOUS_PG_PREFIXES = ['08', '57P'] as const;
const AMBIGUOUS_SOCKET_CODES = new Set([
  'ECONNRESET',
  'ECONNABORTED',
  'EPIPE',
  'ETIMEDOUT',
  'ENOTCONN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ERR_SOCKET_CLOSED',
]);
const AMBIGUOUS_MESSAGE_PATTERN = /connection terminated|query read timeout|connection timeout/i;

export function isAmbiguousCommitError(error: unknown): boolean {
  let current: unknown = error;

  while (current instanceof Error) {
    const code = (current as { code?: unknown }).code;
    if (
      typeof code === 'string' &&
      (AMBIGUOUS_PG_PREFIXES.some((prefix) => code.startsWith(prefix)) ||
        AMBIGUOUS_SOCKET_CODES.has(code))
    ) {
      return true;
    }
    if (AMBIGUOUS_MESSAGE_PATTERN.test(current.message)) {
      return true;
    }
    current = current.cause;
  }

  return false;
}
