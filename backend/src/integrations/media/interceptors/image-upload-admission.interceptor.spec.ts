import {
  type CallHandler,
  Controller,
  type ExecutionContext,
  Module,
  Post,
  ServiceUnavailableException,
  UseInterceptors,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventEmitter } from 'node:events';
import { lastValueFrom, of, Subject, throwError } from 'rxjs';
import {
  MEDIA_IMAGE_CONCURRENCY_LIMIT,
  MEDIA_IMAGE_QUEUE_LIMIT,
} from '../constants/media.constants';
import { MediaModule } from '../media.module';
import { ImageAdmissionService } from '../services/image-admission.service';
import { ImageUploadAdmissionInterceptor } from './image-upload-admission.interceptor';

function mockHttpContext(contentType?: string) {
  const response = new EventEmitter() as EventEmitter & { writableFinished: boolean };
  response.writableFinished = false;
  const request =
    contentType === undefined ? undefined : { headers: { 'content-type': contentType } };
  const context = {
    getType: () => 'http',
    switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }),
  } as unknown as ExecutionContext;

  return { context, response };
}

@Controller('test-chat')
class FakeChatUploadController {
  constructor(readonly admission: ImageAdmissionService) {}

  @Post()
  @UseInterceptors(ImageUploadAdmissionInterceptor)
  upload(): string {
    return 'chat';
  }
}

@Controller('test-profile')
class FakeAvatarUploadController {
  constructor(readonly admission: ImageAdmissionService) {}

  @Post()
  @UseInterceptors(ImageUploadAdmissionInterceptor)
  upload(): string {
    return 'avatar';
  }
}

@Module({ controllers: [FakeChatUploadController] })
class FakeChatModule {}

@Module({ controllers: [FakeAvatarUploadController] })
class FakeProfileModule {}

describe('ImageUploadAdmissionInterceptor', () => {
  it('should share a single ImageAdmissionService semaphore across separate feature modules', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MediaModule, FakeChatModule, FakeProfileModule],
    }).compile();

    const chatCtrl = moduleRef.get(FakeChatUploadController);
    const avatarCtrl = moduleRef.get(FakeAvatarUploadController);

    expect(chatCtrl.admission).toBe(avatarCtrl.admission);

    await moduleRef.close();
  });

  it('should enforce shared concurrency and queue limits across mixed chat and avatar uploads', async () => {
    const admission = new ImageAdmissionService();
    const chatInterceptor = new ImageUploadAdmissionInterceptor(admission);
    const avatarInterceptor = new ImageUploadAdmissionInterceptor(admission);
    const subjects = Array.from(
      { length: MEDIA_IMAGE_CONCURRENCY_LIMIT + MEDIA_IMAGE_QUEUE_LIMIT },
      () => new Subject<string>(),
    );
    const calls = subjects.map((subject, index) => {
      const { context } = mockHttpContext();
      const interceptor = index % 2 === 0 ? chatInterceptor : avatarInterceptor;
      const handle = jest.fn(() => subject.asObservable());
      return {
        handle,
        promise: lastValueFrom(interceptor.intercept(context, { handle } as CallHandler)).catch(
          () => undefined,
        ),
      };
    });

    await new Promise(setImmediate);
    for (let index = 0; index < MEDIA_IMAGE_CONCURRENCY_LIMIT; index += 1) {
      expect(calls[index].handle).toHaveBeenCalledTimes(1);
    }
    expect(calls[MEDIA_IMAGE_CONCURRENCY_LIMIT].handle).not.toHaveBeenCalled();
    expect(chatInterceptor.getActiveCount()).toBe(MEDIA_IMAGE_CONCURRENCY_LIMIT);
    expect(avatarInterceptor.getQueuedCount()).toBe(MEDIA_IMAGE_QUEUE_LIMIT);

    const overflowHandle = jest.fn(() => of('overflow'));
    const { context: overflowCtx } = mockHttpContext();
    await expect(
      lastValueFrom(avatarInterceptor.intercept(overflowCtx, { handle: overflowHandle })),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(overflowHandle).not.toHaveBeenCalled();

    for (let index = 0; index < subjects.length; index += 1) {
      subjects[index].next(`done-${index}`);
      subjects[index].complete();
    }
    await Promise.all(calls.map((item) => item.promise));

    expect(admission.getActiveCount()).toBe(0);
    expect(admission.getQueuedCount()).toBe(0);
  });

  it('should release slot on error and remove queued caller on client disconnect', async () => {
    const admission = new ImageAdmissionService();
    const interceptor = new ImageUploadAdmissionInterceptor(admission);
    const failing = mockHttpContext();

    await expect(
      lastValueFrom(
        interceptor.intercept(failing.context, {
          handle: () => throwError(() => new Error('multer error')),
        }),
      ),
    ).rejects.toThrow('multer error');
    expect(interceptor.getActiveCount()).toBe(0);

    const active = Array.from({ length: MEDIA_IMAGE_CONCURRENCY_LIMIT }, () => new Subject<void>());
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

    const jsonHandle = jest.fn(() => of('json-ok'));
    await expect(
      lastValueFrom(
        interceptor.intercept(mockHttpContext('application/json').context, { handle: jsonHandle }),
      ),
    ).resolves.toBe('json-ok');
    expect(jsonHandle).toHaveBeenCalledTimes(1);

    for (const subject of active) {
      subject.next();
      subject.complete();
    }
    await new Promise(setImmediate);
    expect(interceptor.getActiveCount()).toBe(0);
  });
});
