import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { THROTTLE_ERROR_MESSAGE } from '@/common/constants/http.constants';
import { ROLE_NAMES } from '@/common/enums/role.enum';
import { UserThrottle } from '@/common/guards/user-throttle.guard';
import {
  MEDIA_CACHE_CONTROL_NO_STORE,
  MEDIA_IMAGE_MAX_BYTES,
} from '@/integrations/media/constants/media.constants';
import { ImageUploadAdmissionInterceptor } from '@/integrations/media/interceptors/image-upload-admission.interceptor';
import { streamPrivateImageResponse } from '@/integrations/media/utils/http-image-stream.util';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import {
  PROFILE_AVATAR_FILE_FIELD,
  PROFILE_AVATAR_MAX_FIELDS,
  PROFILE_AVATAR_MAX_FILES,
  PROFILE_AVATAR_MAX_PARTS,
  PROFILE_ROUTES,
  PROFILE_USER_THROTTLE,
} from '../constants/profile.constants';
import { ProfileAvatarService } from '../services/profile-avatar.service';
import type { ProfileResponse } from '../types/profile.types';

@Controller(PROFILE_ROUTES.BASE)
@Roles(...ROLE_NAMES)
export class ProfileAvatarController {
  constructor(private readonly avatars: ProfileAvatarService) {}

  @Post(PROFILE_ROUTES.AVATAR)
  @HttpCode(HttpStatus.OK)
  @UserThrottle({
    key: 'profile-avatar-upload',
    ...PROFILE_USER_THROTTLE.AVATAR_UPLOAD,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @UseInterceptors(
    ImageUploadAdmissionInterceptor,
    FileInterceptor(PROFILE_AVATAR_FILE_FIELD, {
      storage: memoryStorage(),
      limits: {
        fileSize: MEDIA_IMAGE_MAX_BYTES,
        files: PROFILE_AVATAR_MAX_FILES,
        fields: PROFILE_AVATAR_MAX_FIELDS,
        parts: PROFILE_AVATAR_MAX_PARTS,
      },
    }),
  )
  uploadAvatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ProfileResponse> {
    return this.avatars.uploadAvatar(user.userId, file);
  }

  @Delete(PROFILE_ROUTES.AVATAR)
  @HttpCode(HttpStatus.OK)
  @UserThrottle({
    key: 'profile-avatar-remove',
    ...PROFILE_USER_THROTTLE.AVATAR_REMOVE,
    message: THROTTLE_ERROR_MESSAGE,
  })
  removeAvatar(@CurrentUser() user: AuthUser): Promise<ProfileResponse> {
    return this.avatars.removeAvatar(user.userId);
  }

  @Get(PROFILE_ROUTES.AVATAR)
  async getOwnAvatar(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const avatar = await this.avatars.getOwnAvatarStream(user.userId);

    return streamPrivateImageResponse(res, avatar, MEDIA_CACHE_CONTROL_NO_STORE);
  }
}
