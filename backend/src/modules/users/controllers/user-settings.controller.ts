import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ROLE_NAMES } from '@/common/enums/role.enum';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { USER_SETTINGS_ROUTES } from '../constants/user-settings.constants';
import {
  updateUserSettingsSchema,
  type UpdateUserSettingsDto,
} from '../dto/update-user-settings.dto';
import { UserSettingsService } from '../services/user-settings.service';
import type { UserSettingsResponse } from '../types/user-settings.types';

@Controller(USER_SETTINGS_ROUTES.BASE)
@Roles(...ROLE_NAMES)
export class UserSettingsController {
  constructor(private readonly userSettingsService: UserSettingsService) {}

  @Get()
  getSettings(@CurrentUser() user: AuthUser): Promise<UserSettingsResponse> {
    return this.userSettingsService.getSettings(user.userId);
  }

  @Patch()
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateUserSettingsSchema)) dto: UpdateUserSettingsDto,
  ): Promise<UserSettingsResponse> {
    return this.userSettingsService.updateSettings(user.userId, dto);
  }
}
