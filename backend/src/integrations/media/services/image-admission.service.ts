import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Response } from 'express';
import { Observable, type Subscription, defer, finalize, throwError } from 'rxjs';
import {
  MEDIA_IMAGE_CONCURRENCY_LIMIT,
  MEDIA_IMAGE_QUEUE_LIMIT,
  MEDIA_UNAVAILABLE_MESSAGE,
} from '../constants/media.constants';

type QueuedWaiter = {
  grant: () => void;
  reject: (error: Error) => void;
  cleanup: () => void;
  abortedError: Error | null;
};

@Injectable()
export class ImageAdmissionService {
  private activeCount = 0;
  private readonly waiters: QueuedWaiter[] = [];

  admit(response: Response | undefined, execute: () => Observable<unknown>): Observable<unknown> {
    if (this.activeCount < MEDIA_IMAGE_CONCURRENCY_LIMIT) {
      this.activeCount += 1;
      return this.runHeld(execute);
    }

    if (this.waiters.length >= MEDIA_IMAGE_QUEUE_LIMIT) {
      return throwError(() => new ServiceUnavailableException(MEDIA_UNAVAILABLE_MESSAGE));
    }

    const waiter = this.enqueueWaiter(response);

    return this.observeQueued(waiter, execute);
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  getQueuedCount(): number {
    return this.waiters.length;
  }

  private runHeld(execute: () => Observable<unknown>): Observable<unknown> {
    let released = false;
    const releaseOnce = (): void => {
      if (!released) {
        released = true;
        this.releaseSlot();
      }
    };

    return defer(execute).pipe(finalize(releaseOnce));
  }

  private observeQueued(
    waiter: QueuedWaiter,
    execute: () => Observable<unknown>,
  ): Observable<unknown> {
    return new Observable<unknown>((subscriber) => {
      if (waiter.abortedError) {
        subscriber.error(waiter.abortedError);
        return undefined;
      }

      let activeSubscription: Subscription | undefined;
      let ownsSlot = false;

      waiter.grant = () => {
        ownsSlot = true;
        if (subscriber.closed) {
          ownsSlot = false;
          this.releaseSlot();
          return;
        }
        activeSubscription = defer(execute)
          .pipe(
            finalize(() => {
              if (ownsSlot) {
                ownsSlot = false;
                this.releaseSlot();
              }
            }),
          )
          .subscribe(subscriber);
      };
      waiter.reject = (error: Error) => {
        subscriber.error(error);
      };

      return () => {
        this.removeWaiter(waiter);
        activeSubscription?.unsubscribe();
        if (ownsSlot) {
          ownsSlot = false;
          this.releaseSlot();
        }
      };
    });
  }

  private enqueueWaiter(response: Response | undefined): QueuedWaiter {
    const noop = (): void => undefined;
    const waiter: QueuedWaiter = {
      grant: noop,
      reject: noop,
      cleanup: noop,
      abortedError: null,
    };

    const onClose = (): void => {
      if (response?.writableFinished) {
        return;
      }
      if (this.removeWaiter(waiter)) {
        const error = new ServiceUnavailableException(MEDIA_UNAVAILABLE_MESSAGE);
        waiter.abortedError = error;
        waiter.reject(error);
      }
    };

    waiter.cleanup = () => {
      response?.off('close', onClose);
    };
    response?.once('close', onClose);
    this.waiters.push(waiter);

    return waiter;
  }

  private removeWaiter(waiter: QueuedWaiter): boolean {
    const index = this.waiters.indexOf(waiter);
    if (index === -1) {
      return false;
    }

    this.waiters.splice(index, 1);
    waiter.cleanup();
    return true;
  }

  private releaseSlot(): void {
    const nextWaiter = this.waiters.shift();
    if (nextWaiter) {
      nextWaiter.cleanup();
      nextWaiter.grant();
      return;
    }

    this.activeCount -= 1;
  }
}
