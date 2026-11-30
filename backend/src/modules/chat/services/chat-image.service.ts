import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  CHAT_ERROR_MESSAGES,
  CHAT_IMAGE_CONCURRENCY_LIMIT,
  CHAT_IMAGE_QUEUE_LIMIT,
} from '../constants/chat.constants';
import { type NormalizedChatImage, normalizeChatImage } from '../utils/chat-image-processor.util';

@Injectable()
export class ChatImageService {
  private activeCount = 0;
  private readonly waiters: Array<() => void> = [];

  async process(buffer: Buffer): Promise<NormalizedChatImage> {
    await this.acquireSlot();

    try {
      return await normalizeChatImage(buffer);
    } finally {
      this.releaseSlot();
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  getQueuedCount(): number {
    return this.waiters.length;
  }

  private async acquireSlot(): Promise<void> {
    if (this.activeCount < CHAT_IMAGE_CONCURRENCY_LIMIT) {
      this.activeCount += 1;
      return;
    }

    if (this.waiters.length >= CHAT_IMAGE_QUEUE_LIMIT) {
      throw new ServiceUnavailableException(CHAT_ERROR_MESSAGES.STORAGE_UNAVAILABLE);
    }

    await new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
    this.activeCount += 1;
  }

  private releaseSlot(): void {
    this.activeCount -= 1;
    const next = this.waiters.shift();
    if (next) {
      next();
    }
  }
}
