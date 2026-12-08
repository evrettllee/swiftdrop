import { applyDecorators, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ImageUploadAdmissionInterceptor } from '@/integrations/media/interceptors/image-upload-admission.interceptor';
import {
  SUPPORT_ATTACHMENT_FIELD_SIZE_BYTES,
  SUPPORT_ATTACHMENT_FILE_FIELD,
  SUPPORT_ATTACHMENT_MAX_FILE_BYTES,
  SUPPORT_ATTACHMENT_MAX_FILES,
  SUPPORT_MESSAGE_MULTIPART_MAX_FIELDS,
  SUPPORT_MESSAGE_MULTIPART_MAX_PARTS,
  SUPPORT_TICKET_MULTIPART_MAX_FIELDS,
  SUPPORT_TICKET_MULTIPART_MAX_PARTS,
} from '../constants/support-attachments.constants';

export function supportFilesInterceptor(maxFields: number, maxParts: number) {
  return FilesInterceptor(SUPPORT_ATTACHMENT_FILE_FIELD, SUPPORT_ATTACHMENT_MAX_FILES, {
    storage: memoryStorage(),
    limits: {
      fileSize: SUPPORT_ATTACHMENT_MAX_FILE_BYTES,
      files: SUPPORT_ATTACHMENT_MAX_FILES,
      fields: maxFields,
      parts: maxParts,
      fieldSize: SUPPORT_ATTACHMENT_FIELD_SIZE_BYTES,
    },
  });
}

export function SupportTicketUpload(): MethodDecorator {
  return applyDecorators(
    UseInterceptors(
      ImageUploadAdmissionInterceptor,
      supportFilesInterceptor(
        SUPPORT_TICKET_MULTIPART_MAX_FIELDS,
        SUPPORT_TICKET_MULTIPART_MAX_PARTS,
      ),
    ),
  );
}

export function SupportMessageUpload(): MethodDecorator {
  return applyDecorators(
    UseInterceptors(
      ImageUploadAdmissionInterceptor,
      supportFilesInterceptor(
        SUPPORT_MESSAGE_MULTIPART_MAX_FIELDS,
        SUPPORT_MESSAGE_MULTIPART_MAX_PARTS,
      ),
    ),
  );
}
