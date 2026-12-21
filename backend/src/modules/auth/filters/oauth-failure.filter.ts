import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  ForbiddenException,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  OAUTH_BLOCKED_REDIRECT,
  OAUTH_ERROR_MESSAGES,
  OAUTH_FAILURE_REDIRECT,
  OAUTH_INVITE_PENDING_REDIRECT,
} from '../constants/oauth.constants';
import {
  buildProfileOAuthErrorRedirect,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_STATE_INTENT,
} from '../constants/oauth-link.constants';
import type { OAuthRequest } from '../types/auth.types';

import { InvitePendingException } from '../errors/invite-pending.exception';

function redirectOf(exception: unknown, request: Partial<OAuthRequest>): string {
  if (
    request.oauthStateIntent?.valid &&
    request.oauthStateIntent.intent === OAUTH_STATE_INTENT.LINK
  ) {
    return buildProfileOAuthErrorRedirect(OAUTH_LINK_ERROR_CODES.SESSION_MISMATCH);
  }

  if (exception instanceof InvitePendingException) {
    return OAUTH_INVITE_PENDING_REDIRECT;
  }

  return exception instanceof ForbiddenException ? OAUTH_BLOCKED_REDIRECT : OAUTH_FAILURE_REDIRECT;
}

function describeFailure(exception: unknown): string {
  if (exception instanceof HttpException) {
    return exception.message;
  }

  return exception instanceof Error ? exception.name : OAUTH_ERROR_MESSAGES.UNKNOWN_ERROR;
}

@Catch()
export class OAuthFailureFilter implements ExceptionFilter {
  private readonly logger = new Logger(OAuthFailureFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request =
      typeof http.getRequest === 'function' ? http.getRequest<Partial<OAuthRequest>>() : {};
    const response = http.getResponse<Response>();

    this.logger.warn(`OAuth callback failed: ${describeFailure(exception)}`);
    response.redirect(redirectOf(exception, request));
  }
}
