import { getServerClockOffsetMs } from './server-clock';

export type Clock = {
  now: () => number;
  setTimeout: (callback: () => void, delayMs: number) => number;
  clearTimeout: (timer: number) => void;
};

export const PAGE_CLOCK: Clock = {
  now: () => Date.now() + getServerClockOffsetMs(),
  setTimeout: (callback, delayMs) => window.setTimeout(callback, delayMs),
  clearTimeout: (timer) => window.clearTimeout(timer),
};
