import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable, type Subscription, defer, finalize, throwError } from 'rxjs';
import { HTTP_CONTEXT_TYPE } from '@/common/constants/http.constants';
import {
  CHAT_ERROR_MESSAGES,
  CHAT_IMAGE_CONCURRENCY_LIMIT,
  CHAT_IMAGE_QUEUE_LIMIT,
} from '../constants/chat.constants';

type QueuedAdmission = {
  grant: () => void;
  reject: (error: Error) => void;
  cleanup: () => void;
  abortedError: Error | null;
};

@Injectable()
export class ChatAttachmentAdmissionInterceptor implements NestInterceptor {
  private activeCount = 0;
  private readonly waiters: QueuedAdmission[] = [];

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== HTTP_CONTEXT_TYPE) {
      return next.handle();
    }

    if (this.activeCount < CHAT_IMAGE_CONCURRENCY_LIMIT) {
      this.activeCount += 1;
      return this.runHeld(next);
    }

    if (this.waiters.length >= CHAT_IMAGE_QUEUE_LIMIT) {
      return throwError(
        () => new ServiceUnavailableException(CHAT_ERROR_MESSAGES.STORAGE_UNAVAILABLE),
      );
    }

    const response = context.switchToHttp().getResponse<Response>();
    const waiter = this.enqueueWaiter(response);

    return this.observeQueued(waiter, next);
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  getQueuedCount(): number {
    return this.waiters.length;
  }

  private observeQueued(waiter: QueuedAdmission, next: CallHandler): Observable<unknown> {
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
        activeSubscription = defer(() => next.handle())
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

  private runHeld(next: CallHandler): Observable<unknown> {
    let released = false;
    const releaseOnce = (): void => {
      if (!released) {
        released = true;
        this.releaseSlot();
      }
    };

    return defer(() => next.handle()).pipe(finalize(releaseOnce));
  }

  private enqueueWaiter(response: Response | undefined): QueuedAdmission {
    const noop = (): void => undefined;
    const waiter: QueuedAdmission = {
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
        const error = new ServiceUnavailableException(CHAT_ERROR_MESSAGES.STORAGE_UNAVAILABLE);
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

  private removeWaiter(waiter: QueuedAdmission): boolean {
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
