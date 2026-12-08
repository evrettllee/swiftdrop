import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { THROTTLE_ERROR_MESSAGE } from '@/common/constants/http.constants';
import { ROLE_NAMES } from '@/common/enums/role.enum';
import { UserThrottle } from '@/common/guards/user-throttle.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { AUTH_THROTTLE } from '@/modules/auth/constants/access.constants';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import {
  confirmEmailVerificationSchema,
  type ConfirmEmailVerificationDto,
} from '@/modules/auth/dto/confirm-email-verification.dto';
import { setPasswordSchema, type SetPasswordDto } from '@/modules/auth/dto/set-password.dto';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { PROFILE_ROUTES, PROFILE_USER_THROTTLE } from '../constants/profile.constants';
import { requestEmailChangeSchema, type RequestEmailChangeDto } from '../dto/email-change.dto';
import {
  changePasswordSchema,
  endOtherSessionsSchema,
  type ChangePasswordDto,
  type EndOtherSessionsDto,
} from '../dto/profile-security.dto';
import { updateProfileSchema, type UpdateProfileDto } from '../dto/update-profile.dto';
import { ProfileEmailChangeService } from '../services/profile-email-change.service';
import { ProfileSecurityService } from '../services/profile-security.service';
import { ProfileService } from '../services/profile.service';
import type {
  ProfileActionMessageResponse,
  ProfileEmailChangePendingResponse,
  ProfileResponse,
} from '../types/profile.types';

@Controller(PROFILE_ROUTES.BASE)
@Roles(...ROLE_NAMES)
export class ProfileController {
  constructor(
    private readonly profileService: ProfileService,
    private readonly emailChangeService: ProfileEmailChangeService,
    private readonly securityService: ProfileSecurityService,
  ) {}

  @Get()
  getProfile(@CurrentUser() user: AuthUser): Promise<ProfileResponse> {
    return this.profileService.getProfile(user.userId);
  }

  @Patch()
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: UpdateProfileDto,
  ): Promise<ProfileResponse> {
    return this.profileService.updateProfile(user.userId, dto);
  }

  @Post(PROFILE_ROUTES.EMAIL_CHANGE_REQUEST)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-email-change-request',
    ...PROFILE_USER_THROTTLE.EMAIL_CHANGE_REQUEST,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  requestEmailChange(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(requestEmailChangeSchema)) dto: RequestEmailChangeDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ProfileEmailChangePendingResponse> {
    return this.emailChangeService.request(user.userId, dto, request, response);
  }

  @Post(PROFILE_ROUTES.EMAIL_CHANGE_RESEND)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-email-change-resend',
    ...PROFILE_USER_THROTTLE.EMAIL_CHANGE_RESEND,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  resendEmailChange(@CurrentUser() user: AuthUser): Promise<ProfileEmailChangePendingResponse> {
    return this.emailChangeService.resend(user.userId);
  }

  @Post(PROFILE_ROUTES.EMAIL_CHANGE_CONFIRM)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-email-change-confirm',
    ...PROFILE_USER_THROTTLE.EMAIL_CHANGE_CONFIRM,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  confirmEmailChange(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(confirmEmailVerificationSchema)) dto: ConfirmEmailVerificationDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ProfileResponse> {
    return this.emailChangeService.confirm(user.userId, dto.code, response);
  }

  @Post(PROFILE_ROUTES.EMAIL_CHANGE_CANCEL)
  @HttpCode(HttpStatus.OK)
  cancelEmailChange(@CurrentUser() user: AuthUser): Promise<ProfileEmailChangePendingResponse> {
    return this.emailChangeService.cancel(user.userId);
  }

  @Post(PROFILE_ROUTES.PASSWORD_CHANGE)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-password-change',
    ...PROFILE_USER_THROTTLE.PASSWORD_CHANGE,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) dto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ProfileActionMessageResponse> {
    return this.securityService.changePassword(user.userId, dto, response);
  }

  @Post(PROFILE_ROUTES.PASSWORD_INITIAL)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-password-initial',
    ...PROFILE_USER_THROTTLE.PASSWORD_INITIAL,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  setInitialPassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(setPasswordSchema)) dto: SetPasswordDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ProfileResponse> {
    return this.securityService.setInitialPassword(user.userId, dto, request, response);
  }

  @Post(PROFILE_ROUTES.SESSIONS_END_OTHERS)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-sessions-end-others',
    ...PROFILE_USER_THROTTLE.SESSIONS_END_OTHERS,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  endOtherSessions(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(endOtherSessionsSchema)) dto: EndOtherSessionsDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ProfileActionMessageResponse> {
    return this.securityService.endOtherSessions(user.userId, dto, request, response);
  }
}
