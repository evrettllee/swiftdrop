import { Global, Module } from '@nestjs/common';
import { ImageUploadAdmissionInterceptor } from './interceptors/image-upload-admission.interceptor';
import { ImageAdmissionService } from './services/image-admission.service';
import { ImageProcessingService } from './services/image-processing.service';

@Global()
@Module({
  providers: [ImageAdmissionService, ImageUploadAdmissionInterceptor, ImageProcessingService],
  exports: [ImageAdmissionService, ImageUploadAdmissionInterceptor, ImageProcessingService],
})
export class MediaModule {}
