import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { THROTTLE_ERROR_MESSAGE } from '@/common/constants/http.constants';
import { ROLE_NAMES } from '@/common/enums/role.enum';
import { UserThrottle } from '@/common/guards/user-throttle.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { AUTH_THROTTLE } from '@/modules/auth/constants/access.constants';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import {
  confirmReauthSchema,
  reauthScopeSchema,
  type ConfirmReauthDto,
  type ReauthScopeDto,
} from '@/modules/auth/dto/reauth.dto';
import {
  ReauthService,
  type ReauthChallengeResponse,
} from '@/modules/auth/services/reauth.service';
import type { AuthenticatedRequest, AuthUser } from '@/modules/auth/types/auth.types';
import { PROFILE_ROUTES, PROFILE_USER_THROTTLE } from '../constants/profile.constants';

@Controller(PROFILE_ROUTES.BASE)
@Roles(...ROLE_NAMES)
export class ProfileReauthController {
  constructor(private readonly reauthService: ReauthService) {}

  @Post(PROFILE_ROUTES.REAUTH_REQUEST)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-reauth-request',
    ...PROFILE_USER_THROTTLE.REAUTH_REQUEST,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  requestChallenge(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(reauthScopeSchema)) dto: ReauthScopeDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ReauthChallengeResponse> {
    return this.reauthService.requestChallenge(user.userId, request, dto);
  }

  @Post(PROFILE_ROUTES.REAUTH_RESEND)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-reauth-resend',
    ...PROFILE_USER_THROTTLE.REAUTH_RESEND,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  resendChallenge(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(reauthScopeSchema)) dto: ReauthScopeDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ReauthChallengeResponse> {
    return this.reauthService.resendChallenge(user.userId, request, dto);
  }

  @Post(PROFILE_ROUTES.REAUTH_CONFIRM)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-reauth-confirm',
    ...PROFILE_USER_THROTTLE.REAUTH_CONFIRM,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  confirmChallenge(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(confirmReauthSchema)) dto: ConfirmReauthDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReauthChallengeResponse> {
    return this.reauthService.confirmChallenge(user.userId, request, response, dto);
  }
}
