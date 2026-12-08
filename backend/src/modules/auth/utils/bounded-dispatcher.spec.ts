import { BoundedAsyncDispatcher, withBoundedTimeout } from './bounded-dispatcher';

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe('BoundedAsyncDispatcher', () => {
  it('should cap concurrency, reject saturation, and drain in-flight tasks on close', async () => {
    const gates = [deferred(), deferred(), deferred()];
    let running = 0;
    let maxRunning = 0;
    const processed: number[] = [];
    const onError = jest.fn();
    const dispatcher = new BoundedAsyncDispatcher<number>(
      2,
      1,
      async (item) => {
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        await gates[item].promise;
        processed.push(item);
        running -= 1;
      },
      onError,
    );

    expect(dispatcher.enqueue(0)).toBe(true);
    expect(dispatcher.enqueue(1)).toBe(true);
    expect(dispatcher.enqueue(2)).toBe(true);
    expect(dispatcher.enqueue(3)).toBe(false);
    expect(maxRunning).toBe(1);

    let closed = false;
    const closePromise = dispatcher.close().then(() => {
      closed = true;
    });
    expect(dispatcher.enqueue(0)).toBe(false);
    await Promise.resolve();
    expect(closed).toBe(false);

    gates[0].resolve();
    await closePromise;

    expect(closed).toBe(true);
    expect(processed).toEqual([0]);
    expect(onError).not.toHaveBeenCalled();
  });

  it('should isolate worker errors and enforce bounded timeout without unhandled rejections', async () => {
    const onError = jest.fn();
    const completed: string[] = [];
    const dispatcher = new BoundedAsyncDispatcher<string>(
      4,
      2,
      (item) => {
        if (item === 'fail') {
          return Promise.reject(new Error('boom'));
        }
        completed.push(item);

        return Promise.resolve();
      },
      onError,
    );

    dispatcher.enqueue('fail');
    dispatcher.enqueue('ok');
    await dispatcher.waitForIdle();

    expect(onError).toHaveBeenCalledTimes(1);
    expect(completed).toEqual(['ok']);

    const slow = deferred();
    await expect(
      withBoundedTimeout(slow.promise, 20, () => new Error('ETIMEDOUT')),
    ).rejects.toThrow('ETIMEDOUT');
    slow.reject(new Error('late rejection'));
    await Promise.resolve();
  });
});
