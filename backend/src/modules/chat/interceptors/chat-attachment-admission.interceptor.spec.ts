import {
  type CallHandler,
  type ExecutionContext,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { lastValueFrom, of, Subject, throwError } from 'rxjs';
import { CHAT_IMAGE_CONCURRENCY_LIMIT, CHAT_IMAGE_QUEUE_LIMIT } from '../constants/chat.constants';
import { ChatAttachmentAdmissionInterceptor } from './chat-attachment-admission.interceptor';

function mockHttpContext() {
  const response = new EventEmitter() as EventEmitter & { writableFinished: boolean };
  response.writableFinished = false;
  const context = {
    getType: () => 'http',
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ExecutionContext;

  return { context, response };
}

describe('ChatAttachmentAdmissionInterceptor', () => {
  it('should bound active buffered uploads before invoking Multer and queue excess safely', async () => {
    const interceptor = new ChatAttachmentAdmissionInterceptor();
    const subjects = Array.from(
      { length: CHAT_IMAGE_CONCURRENCY_LIMIT + 1 },
      () => new Subject<string>(),
    );
    const activeCalls = subjects.map((subject) => {
      const { context } = mockHttpContext();
      const handle = jest.fn(() => subject.asObservable());
      return {
        handle,
        promise: lastValueFrom(interceptor.intercept(context, { handle } as CallHandler)),
      };
    });

    await new Promise(setImmediate);
    for (let index = 0; index < CHAT_IMAGE_CONCURRENCY_LIMIT; index += 1) {
      expect(activeCalls[index].handle).toHaveBeenCalledTimes(1);
    }
    expect(activeCalls[CHAT_IMAGE_CONCURRENCY_LIMIT].handle).not.toHaveBeenCalled();

    subjects[0].next('done-0');
    subjects[0].complete();
    await expect(activeCalls[0].promise).resolves.toBe('done-0');

    await new Promise(setImmediate);
    expect(activeCalls[CHAT_IMAGE_CONCURRENCY_LIMIT].handle).toHaveBeenCalledTimes(1);

    for (let index = 1; index < subjects.length; index += 1) {
      subjects[index].next(`done-${index}`);
      subjects[index].complete();
    }
    await Promise.all(activeCalls.map((item) => item.promise));
    expect(interceptor.getActiveCount()).toBe(0);
    expect(interceptor.getQueuedCount()).toBe(0);
  });

  it('should reject requests above concurrency plus queue limit before calling downstream handler', async () => {
    const interceptor = new ChatAttachmentAdmissionInterceptor();
    const totalCap = CHAT_IMAGE_CONCURRENCY_LIMIT + CHAT_IMAGE_QUEUE_LIMIT;
    const held: Array<Subject<void>> = [];

    for (let index = 0; index < totalCap; index += 1) {
      const subject = new Subject<void>();
      held.push(subject);
      const { context } = mockHttpContext();
      void lastValueFrom(
        interceptor.intercept(context, { handle: () => subject.asObservable() }),
      ).catch(() => undefined);
    }

    const overflowHandle = jest.fn(() => of('never'));
    const { context: overflowCtx } = mockHttpContext();
    await expect(
      lastValueFrom(interceptor.intercept(overflowCtx, { handle: overflowHandle })),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(overflowHandle).not.toHaveBeenCalled();

    for (const subject of held) {
      subject.complete();
    }
    await new Promise(setImmediate);
    expect(interceptor.getActiveCount()).toBe(0);
    expect(interceptor.getQueuedCount()).toBe(0);
  });

  it('should release admission slot on error and remove queued caller on disconnect', async () => {
    const interceptor = new ChatAttachmentAdmissionInterceptor();
    const failing = mockHttpContext();
    await expect(
      lastValueFrom(
        interceptor.intercept(failing.context, {
          handle: () => throwError(() => new Error('multer error')),
        }),
      ),
    ).rejects.toThrow('multer error');
    expect(interceptor.getActiveCount()).toBe(0);

    const active = Array.from({ length: CHAT_IMAGE_CONCURRENCY_LIMIT }, () => new Subject<void>());
    for (const subject of active) {
      const { context } = mockHttpContext();
      void lastValueFrom(interceptor.intercept(context, { handle: () => subject.asObservable() }));
    }

    const disconnected = mockHttpContext();
    const queuedHandle = jest.fn(() => of('disconnected'));
    const queuedPromise = lastValueFrom(
      interceptor.intercept(disconnected.context, { handle: queuedHandle }),
    ).catch(() => undefined);
    expect(interceptor.getQueuedCount()).toBe(1);

    disconnected.response.emit('close');
    await queuedPromise;
    expect(queuedHandle).not.toHaveBeenCalled();
    expect(interceptor.getQueuedCount()).toBe(0);

    for (const subject of active) {
      subject.next();
      subject.complete();
    }
    await new Promise(setImmediate);
    expect(interceptor.getActiveCount()).toBe(0);
  });
});
