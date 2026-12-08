import { expect, test } from '@playwright/test';
import { isSoundEnabled, playBeep, setSoundEnabled } from './beep';

test.afterEach(() => {
  setSoundEnabled(true);
});

test('should skip AudioContext initialization when sound is disabled and restore cleanly', async () => {
  let audioConstructed = 0;
  const prevAudio = globalThis.AudioContext;
  const prevNav = globalThis.navigator;

  Object.defineProperty(globalThis, 'AudioContext', {
    configurable: true,
    value: class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      constructor() {
        audioConstructed += 1;
      }
      createOscillator() {
        return {
          type: 'sine',
          frequency: { value: 0 },
          connect: () => ({ connect: () => undefined }),
          start: () => undefined,
          stop: () => undefined,
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
          connect: () => undefined,
        };
      }
    },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userActivation: { hasBeenActive: true } },
  });

  try {
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    await playBeep();
    expect(audioConstructed).toBe(0);

    setSoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
    await playBeep();
    expect(audioConstructed).toBe(1);
  } finally {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: prevAudio });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
});
