import { Controller, Get, HttpException, Req, Res, UseFilters, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ROLE } from '@/common/enums/role.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { AUTH_THROTTLE } from '../constants/access.constants';
import {
  buildAuthLinkRedirect,
  buildProfileOAuthErrorRedirect,
  buildProfileOAuthLinkedRedirect,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_STATE_INTENT,
} from '../constants/oauth-link.constants';
import { OAUTH_SUCCESS_REDIRECT } from '../constants/oauth.constants';
import { AUTH_ROUTES } from '../constants/routes.constants';
import { Public } from '../decorators/public.decorator';
import { Roles } from '../decorators/roles.decorator';
import { OAuthFailureFilter } from '../filters/oauth-failure.filter';
import {
  GoogleAuthGuard,
  GoogleCallbackGuard,
  GoogleLinkGuard,
  YandexAuthGuard,
  YandexCallbackGuard,
  YandexLinkGuard,
} from '../guards/oauth.guards';
import { AuthCookiesService } from '../services/auth-cookies.service';
import { AuthService } from '../services/auth.service';
import { OAuthLinkService } from '../services/oauth-link.service';
import { OAuthProfileLinkService } from '../services/oauth-profile-link.service';
import { OAuthService } from '../services/oauth.service';
import type { OAuthRequest } from '../types/auth.types';

@Controller(AUTH_ROUTES.BASE)
export class OAuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly authCookiesService: AuthCookiesService,
    private readonly oauthService: OAuthService,
    private readonly oauthLinkService: OAuthLinkService,
    private readonly oauthProfileLinkService: OAuthProfileLinkService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Throttle(AUTH_THROTTLE)
  @UseGuards(GoogleAuthGuard)
  @Get(AUTH_ROUTES.GOOGLE)
  googleLogin(): void {}

  @Roles(ROLE.CLIENT)
  @Throttle(AUTH_THROTTLE)
  @UseGuards(GoogleLinkGuard)
  @Get(AUTH_ROUTES.GOOGLE_LINK)
  googleLink(): void {}

  @Public()
  @UseGuards(GoogleCallbackGuard)
  @UseFilters(OAuthFailureFilter)
  @Get(AUTH_ROUTES.GOOGLE_CALLBACK)
  async googleCallback(@Req() request: OAuthRequest, @Res() response: Response): Promise<void> {
    await this.handleCallback(request, response);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @UseGuards(YandexAuthGuard)
  @Get(AUTH_ROUTES.YANDEX)
  yandexLogin(): void {}

  @Roles(ROLE.CLIENT)
  @Throttle(AUTH_THROTTLE)
  @UseGuards(YandexLinkGuard)
  @Get(AUTH_ROUTES.YANDEX_LINK)
  yandexLink(): void {}

  @Public()
  @UseGuards(YandexCallbackGuard)
  @UseFilters(OAuthFailureFilter)
  @Get(AUTH_ROUTES.YANDEX_CALLBACK)
  async yandexCallback(@Req() request: OAuthRequest, @Res() response: Response): Promise<void> {
    await this.handleCallback(request, response);
  }

  private async handleCallback(request: OAuthRequest, response: Response): Promise<void> {
    const intent = request.oauthStateIntent;
    if (intent?.valid && intent.intent === OAUTH_STATE_INTENT.LINK) {
      await this.completeProfileLinkCallback(request, response, intent.userId, intent.sessionHash);
      return;
    }
    const attempt = await this.oauthService.resolveLoginAttempt(request.user);
    if (attempt.kind === 'pending_link') {
      await this.oauthLinkService.createPendingLink(response, attempt.user, request.user);
      response.redirect(buildAuthLinkRedirect(request.user.provider));
      return;
    }
    const result = await this.authService.issueOAuthSession(attempt.user);
    this.authCookiesService.setSession(response, result);
    response.redirect(OAUTH_SUCCESS_REDIRECT);
  }

  private async completeProfileLinkCallback(
    request: OAuthRequest,
    response: Response,
    expectedUserId: number,
    expectedSessionHash: string,
  ): Promise<void> {
    const jwtSecret = this.config.getOrThrow<string>(ENV_KEYS.JWT_ACCESS_SECRET);
    const ok = await this.oauthProfileLinkService.verifyActiveLinkSession(
      request,
      expectedUserId,
      expectedSessionHash,
      jwtSecret,
    );
    if (!ok) {
      response.redirect(buildProfileOAuthErrorRedirect(OAUTH_LINK_ERROR_CODES.SESSION_MISMATCH));
      return;
    }
    try {
      await this.oauthProfileLinkService.completeProfileLink(expectedUserId, request.user);
      response.redirect(buildProfileOAuthLinkedRedirect(request.user.provider));
    } catch (error) {
      const body = error instanceof HttpException ? error.getResponse() : null;
      const code =
        typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
          ? body.code
          : OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT;
      response.redirect(buildProfileOAuthErrorRedirect(code));
    }
  }
}
