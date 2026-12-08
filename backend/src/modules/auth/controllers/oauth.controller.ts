import { Controller, Get, Req, Res, UseFilters, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AUTH_THROTTLE } from '../constants/access.constants';
import { OAUTH_SUCCESS_REDIRECT } from '../constants/oauth.constants';
import { AUTH_ROUTES } from '../constants/routes.constants';
import { Public } from '../decorators/public.decorator';
import { OAuthFailureFilter } from '../filters/oauth-failure.filter';
import {
  GoogleAuthGuard,
  GoogleCallbackGuard,
  YandexAuthGuard,
  YandexCallbackGuard,
} from '../guards/oauth.guards';
import { AuthCookiesService } from '../services/auth-cookies.service';
import { AuthService } from '../services/auth.service';
import type { OAuthRequest } from '../types/auth.types';

@Controller(AUTH_ROUTES.BASE)
export class OAuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly authCookiesService: AuthCookiesService,
  ) {}

  @Public()
  @Throttle(AUTH_THROTTLE)
  @UseGuards(GoogleAuthGuard)
  @Get(AUTH_ROUTES.GOOGLE)
  googleLogin(): void {}

  @Public()
  @UseGuards(GoogleCallbackGuard)
  @UseFilters(OAuthFailureFilter)
  @Get(AUTH_ROUTES.GOOGLE_CALLBACK)
  async googleCallback(@Req() request: OAuthRequest, @Res() response: Response): Promise<void> {
    await this.completeOAuthLogin(request, response);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @UseGuards(YandexAuthGuard)
  @Get(AUTH_ROUTES.YANDEX)
  yandexLogin(): void {}

  @Public()
  @UseGuards(YandexCallbackGuard)
  @UseFilters(OAuthFailureFilter)
  @Get(AUTH_ROUTES.YANDEX_CALLBACK)
  async yandexCallback(@Req() request: OAuthRequest, @Res() response: Response): Promise<void> {
    await this.completeOAuthLogin(request, response);
  }

  private async completeOAuthLogin(request: OAuthRequest, response: Response): Promise<void> {
    const result = await this.authService.loginWithOAuth(request.user);

    this.authCookiesService.setSession(response, result);
    response.redirect(OAUTH_SUCCESS_REDIRECT);
  }
}
