import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { THROTTLE_ERROR_MESSAGE } from '@/common/constants/http.constants';
import { OAUTH_PROVIDER, type OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { UserThrottle } from '@/common/guards/user-throttle.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { AUTH_THROTTLE } from '@/modules/auth/constants/access.constants';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import {
  startProfileOAuthLinkSchema,
  unlinkProfileOAuthSchema,
  type StartProfileOAuthLinkDto,
  type UnlinkProfileOAuthDto,
} from '@/modules/auth/dto/oauth-link.dto';
import type { AuthenticatedRequest, AuthUser } from '@/modules/auth/types/auth.types';
import { PROFILE_ROUTES, PROFILE_USER_THROTTLE } from '../constants/profile.constants';
import {
  ProfileOAuthService,
  type ProfileOAuthStartResponse,
} from '../services/profile-oauth.service';
import type { ProfileResponse } from '../types/profile.types';

@Controller(PROFILE_ROUTES.BASE)
@Roles(ROLE.CLIENT)
export class ProfileOAuthController {
  constructor(private readonly profileOAuthService: ProfileOAuthService) {}

  @Post(PROFILE_ROUTES.SIGN_IN_METHODS_OAUTH_START)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-oauth-link-start',
    ...PROFILE_USER_THROTTLE.OAUTH_LINK_START,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  startOAuthLink(
    @CurrentUser() user: AuthUser,
    @Param('provider', new ParseEnumPipe(OAUTH_PROVIDER)) provider: OAuthProvider,
    @Body(new ZodValidationPipe(startProfileOAuthLinkSchema)) dto: StartProfileOAuthLinkDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ProfileOAuthStartResponse> {
    return this.profileOAuthService.startLink(user.userId, provider, dto, request, response);
  }

  @Delete(PROFILE_ROUTES.SIGN_IN_METHODS_OAUTH_UNLINK)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'profile-oauth-unlink',
    ...PROFILE_USER_THROTTLE.OAUTH_UNLINK,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  unlinkOAuthProvider(
    @CurrentUser() user: AuthUser,
    @Param('provider', new ParseEnumPipe(OAUTH_PROVIDER)) provider: OAuthProvider,
    @Body(new ZodValidationPipe(unlinkProfileOAuthSchema)) dto: UnlinkProfileOAuthDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ProfileResponse> {
    return this.profileOAuthService.unlinkProvider(user.userId, provider, dto, request, response);
  }
}
