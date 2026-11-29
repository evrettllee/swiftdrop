export class BoundedAsyncDispatcher<T> {
  private readonly queue: T[] = [];
  private readonly activeTasks = new Set<Promise<void>>();
  private readonly idleResolvers: Array<() => void> = [];
  private closed = false;

  constructor(
    private readonly capacity: number,
    private readonly concurrency: number,
    private readonly worker: (item: T) => Promise<void>,
    private readonly onError: (error: unknown) => void,
  ) {}

  enqueue(item: T): boolean {
    if (this.closed || this.queue.length >= this.capacity) {
      return false;
    }

    this.queue.push(item);
    this.pump();

    return true;
  }

  async waitForIdle(): Promise<void> {
    if (this.isIdle()) {
      return;
    }

    await new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  async close(): Promise<void> {
    this.closed = true;
    this.queue.length = 0;

    while (this.activeTasks.size > 0) {
      await Promise.allSettled([...this.activeTasks]);
    }

    this.resolveIdleWaiters();
  }

  private pump(): void {
    while (!this.closed && this.activeTasks.size < this.concurrency && this.queue.length > 0) {
      const next = this.queue.shift();
      if (next !== undefined) {
        this.startTask(next);
      }
    }
  }

  private startTask(item: T): void {
    let tracked: Promise<void>;
    tracked = (async () => {
      try {
        await this.worker(item);
      } catch (error) {
        this.onError(error);
      } finally {
        this.activeTasks.delete(tracked);
        if (!this.closed) {
          this.pump();
        }
        if (this.isIdle()) {
          this.resolveIdleWaiters();
        }
      }
    })();

    this.activeTasks.add(tracked);
  }

  private isIdle(): boolean {
    return this.activeTasks.size === 0 && (this.closed || this.queue.length === 0);
  }

  private resolveIdleWaiters(): void {
    while (this.idleResolvers.length > 0) {
      this.idleResolvers.shift()?.();
    }
  }
}

export async function withBoundedTimeout<T>(
  work: Promise<T>,
  timeoutMs: number,
  createTimeoutError: () => Error,
): Promise<T> {
  work.catch(() => undefined);

  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(createTimeoutError()), timeoutMs);
  });

  try {
    return await Promise.race([work, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
