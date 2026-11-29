import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  mixin,
  type Type,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request, Response } from 'express';
import { OAUTH_PROVIDER, type OAuthProvider } from '@/common/enums/oauth-provider.enum';
import {
  GOOGLE_STRATEGY_NAME,
  OAUTH_ERROR_MESSAGES,
  YANDEX_STRATEGY_NAME,
} from '../constants/oauth.constants';
import { OAuthStateService } from '../services/oauth-state.service';

export function createOAuthInitiateGuard(
  strategyName: string,
  provider: OAuthProvider,
): Type<CanActivate> {
  @Injectable()
  class OAuthInitiateGuard extends AuthGuard(strategyName) {
    constructor(@Inject(OAuthStateService) private readonly oauthStateService: OAuthStateService) {
      super();
    }

    getAuthenticateOptions(context: ExecutionContext): { state: string } {
      const response = context.switchToHttp().getResponse<Response>();

      return { state: this.oauthStateService.issue(response, provider) };
    }
  }

  return mixin(OAuthInitiateGuard);
}

export function createOAuthCallbackGuard(
  strategyName: string,
  provider: OAuthProvider,
): Type<CanActivate> {
  @Injectable()
  class OAuthCallbackGuard extends AuthGuard(strategyName) {
    constructor(@Inject(OAuthStateService) private readonly oauthStateService: OAuthStateService) {
      super();
    }

    canActivate(context: ExecutionContext) {
      const http = context.switchToHttp();
      const request = http.getRequest<Request>();
      const response = http.getResponse<Response>();

      if (!this.oauthStateService.verify(request, response, provider)) {
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.INVALID_STATE);
      }

      return super.canActivate(context);
    }

    handleRequest<TUser>(error: unknown, user: TUser | false): TUser {
      if (error || !user) {
        throw new UnauthorizedException(OAUTH_ERROR_MESSAGES.LOGIN_FAILED);
      }

      return user;
    }
  }

  return mixin(OAuthCallbackGuard);
}

export const GoogleAuthGuard = createOAuthInitiateGuard(
  GOOGLE_STRATEGY_NAME,
  OAUTH_PROVIDER.GOOGLE,
);
export const GoogleCallbackGuard = createOAuthCallbackGuard(
  GOOGLE_STRATEGY_NAME,
  OAUTH_PROVIDER.GOOGLE,
);
export const YandexAuthGuard = createOAuthInitiateGuard(
  YANDEX_STRATEGY_NAME,
  OAUTH_PROVIDER.YANDEX,
);
export const YandexCallbackGuard = createOAuthCallbackGuard(
  YANDEX_STRATEGY_NAME,
  OAUTH_PROVIDER.YANDEX,
);
