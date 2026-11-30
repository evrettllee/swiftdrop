import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import { HTTP_CONTEXT_TYPE } from '@/common/constants/http.constants';
import { ImageAdmissionService } from '../services/image-admission.service';

@Injectable()
export class ImageUploadAdmissionInterceptor implements NestInterceptor {
  constructor(private readonly admission: ImageAdmissionService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== HTTP_CONTEXT_TYPE) {
      return next.handle();
    }

    const response = context.switchToHttp().getResponse<Response>();

    return this.admission.admit(response, () => next.handle());
  }

  getActiveCount(): number {
    return this.admission.getActiveCount();
  }

  getQueuedCount(): number {
    return this.admission.getQueuedCount();
  }
}
