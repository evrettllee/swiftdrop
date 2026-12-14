import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const WINDOW_MS = 61_000;
const WRITES_ALLOWED = 18;
const LOGINS_ALLOWED = 9;
const REGISTERS_ALLOWED = 9;
const LINK_OPENS_ALLOWED = 4;
const LOCK_RETRY_MS = 25;
const LOCK_STALE_MS = 10_000;
const STATE_FILE = join(tmpdir(), 'swiftdrop-e2e-rate-window.json');
const LOCK_FILE = join(tmpdir(), 'swiftdrop-e2e-rate-window.lock');

type Bucket = 'writes' | 'logins' | 'registers' | 'linkOpens';
type PaceState = Record<Bucket, number[]>;

function isAlreadyExists(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST';
}

function clearStaleLock(): void {
  try {
    const age = Date.now() - statSync(LOCK_FILE).mtimeMs;

    if (age > LOCK_STALE_MS) {
      unlinkSync(LOCK_FILE);
    }
  } catch {
    return;
  }
}

async function acquireLock(): Promise<number> {
  while (true) {
    try {
      return openSync(LOCK_FILE, 'wx');
    } catch (error) {
      if (!isAlreadyExists(error)) {
        throw error;
      }

      clearStaleLock();
      await delay(LOCK_RETRY_MS);
    }
  }
}

function parseTimestamps(raw: unknown, now: number): number[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.filter(
    (entry): entry is number =>
      typeof entry === 'number' && Number.isFinite(entry) && now - entry < WINDOW_MS,
  );
}

function readState(now: number): PaceState {
  if (!existsSync(STATE_FILE)) {
    return { writes: [], logins: [], registers: [], linkOpens: [] };
  }

  try {
    const parsed: unknown = JSON.parse(readFileSync(STATE_FILE, 'utf8'));

    if (typeof parsed !== 'object' || parsed === null) {
      return { writes: [], logins: [], registers: [], linkOpens: [] };
    }

    return {
      writes: parseTimestamps('writes' in parsed ? parsed.writes : undefined, now),
      logins: parseTimestamps('logins' in parsed ? parsed.logins : undefined, now),
      registers: parseTimestamps('registers' in parsed ? parsed.registers : undefined, now),
      linkOpens: parseTimestamps('linkOpens' in parsed ? parsed.linkOpens : undefined, now),
    };
  } catch {
    return { writes: [], logins: [], registers: [], linkOpens: [] };
  }
}

async function withLock<T>(fn: () => T): Promise<T> {
  const fd = await acquireLock();

  try {
    return fn();
  } finally {
    closeSync(fd);

    try {
      unlinkSync(LOCK_FILE);
    } catch {
      void 0;
    }
  }
}

async function paceBucket(
  bucket: Bucket,
  allowed: number,
  onWait?: (waitMs: number) => void,
): Promise<void> {
  const slotTime = await withLock(() => {
    const now = Date.now();
    const state = readState(now);
    const bucketTimes = state[bucket].sort((a, b) => a - b);

    if (bucketTimes.length < allowed) {
      bucketTimes.push(now);
      state[bucket] = bucketTimes;
      writeFileSync(STATE_FILE, JSON.stringify(state), 'utf8');

      return now;
    }

    const oldest = bucketTimes.shift();
    const nextSlot = oldest === undefined ? now : Math.max(now, oldest + WINDOW_MS);
    bucketTimes.push(nextSlot);
    state[bucket] = bucketTimes;
    writeFileSync(STATE_FILE, JSON.stringify(state), 'utf8');

    return nextSlot;
  });

  const initialWait = slotTime - Date.now();

  if (initialWait > 0) {
    onWait?.(initialWait);
  }

  while (true) {
    const remainingMs = slotTime - Date.now();

    if (remainingMs <= 0) {
      return;
    }

    await delay(remainingMs);
  }
}

export async function paceAdminWrite(): Promise<void> {
  await paceBucket('writes', WRITES_ALLOWED);
}

export async function paceStandLogin(): Promise<void> {
  await paceBucket('logins', LOGINS_ALLOWED);
}

export async function paceClientRegister(onWait?: (waitMs: number) => void): Promise<void> {
  await paceBucket('registers', REGISTERS_ALLOWED, onWait);
}

export async function paceLinkOpen(onWait?: (waitMs: number) => void): Promise<void> {
  await paceBucket('linkOpens', LINK_OPENS_ALLOWED, onWait);
}

export async function resetPaceState(): Promise<void> {
  await withLock(() => {
    writeFileSync(
      STATE_FILE,
      JSON.stringify({ writes: [], logins: [], registers: [], linkOpens: [] }),
      'utf8',
    );
  });
}
