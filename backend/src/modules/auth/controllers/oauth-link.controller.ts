import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { AUTH_THROTTLE } from '../constants/access.constants';
import { AUTH_ROUTES } from '../constants/routes.constants';
import { Public } from '../decorators/public.decorator';
import { confirmOAuthLinkOtpSchema, type ConfirmOAuthLinkOtpDto } from '../dto/oauth-link.dto';
import { AuthCookiesService } from '../services/auth-cookies.service';
import { OAuthLinkService } from '../services/oauth-link.service';
import { OAuthLinkOtpService, type OAuthLinkOtpResponse } from '../services/oauth-link-otp.service';
import type { PendingOAuthLinkState } from '../services/oauth-link.service';
import type { AuthResponse } from '../types/auth.types';

@Controller(AUTH_ROUTES.BASE)
export class OAuthLinkController {
  constructor(
    private readonly oauthLinkService: OAuthLinkService,
    private readonly oauthLinkOtpService: OAuthLinkOtpService,
    private readonly authCookiesService: AuthCookiesService,
  ) {}

  @Public()
  @Get(AUTH_ROUTES.OAUTH_LINK_PENDING)
  getPendingLink(@Req() request: Request): Promise<PendingOAuthLinkState> {
    return this.oauthLinkService.getPendingState(request);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post(AUTH_ROUTES.OAUTH_LINK_CONSENT)
  @HttpCode(HttpStatus.OK)
  async confirmWithConsent(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const result = await this.oauthLinkService.confirmWithConsent(request, response);
    this.authCookiesService.setSession(response, result);

    return { user: result.user };
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post(AUTH_ROUTES.OAUTH_LINK_OTP_REQUEST)
  @HttpCode(HttpStatus.OK)
  requestLinkOtp(@Req() request: Request): Promise<OAuthLinkOtpResponse> {
    return this.oauthLinkOtpService.requestOtp(request);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post(AUTH_ROUTES.OAUTH_LINK_OTP_CONFIRM)
  @HttpCode(HttpStatus.OK)
  async confirmWithOtp(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body(new ZodValidationPipe(confirmOAuthLinkOtpSchema)) dto: ConfirmOAuthLinkOtpDto,
  ): Promise<AuthResponse> {
    const result = await this.oauthLinkOtpService.confirmWithOtp(request, response, dto.code);
    this.authCookiesService.setSession(response, result);

    return { user: result.user };
  }

  @Public()
  @Post(AUTH_ROUTES.OAUTH_LINK_CANCEL)
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelPendingLink(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.oauthLinkService.cancelPendingLink(request, response);
  }
}
