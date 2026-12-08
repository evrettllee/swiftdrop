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

const CONTENT_TYPE_HEADER = 'content-type';
const MULTIPART_FORM_DATA_PREFIX = 'multipart/form-data';

type HttpRequestWithHeaders = {
  headers?: Record<string, string | string[] | undefined>;
};

function isNonMultipartRequest(request: HttpRequestWithHeaders | undefined): boolean {
  const rawHeader = request?.headers?.[CONTENT_TYPE_HEADER];
  const contentType = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  return (
    typeof contentType === 'string' &&
    !contentType.trim().toLowerCase().startsWith(MULTIPART_FORM_DATA_PREFIX)
  );
}

@Injectable()
export class ImageUploadAdmissionInterceptor implements NestInterceptor {
  constructor(private readonly admission: ImageAdmissionService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== HTTP_CONTEXT_TYPE) {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request =
      typeof http.getRequest === 'function'
        ? http.getRequest<HttpRequestWithHeaders | undefined>()
        : undefined;

    if (isNonMultipartRequest(request)) {
      return next.handle();
    }

    const response = http.getResponse<Response>();

    return this.admission.admit(response, () => next.handle());
  }

  getActiveCount(): number {
    return this.admission.getActiveCount();
  }

  getQueuedCount(): number {
    return this.admission.getQueuedCount();
  }
}
