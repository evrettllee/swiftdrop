import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  OAUTH_LINK_COOKIE_SEPARATOR,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_MESSAGES,
} from '../constants/oauth-link.constants';
import type { OAuthLinkRequestRow } from './oauth-link-transactions';
import { hashOpaqueToken } from './opaque-token';

export type ParsedPendingCookie = { tokenHash: string; browserBindingHash: string };

const INIT_COOKIE_SEPARATOR = ':';
const INIT_COOKIE_PARTS = 3;

export function formatOAuthLinkInitCookie(
  provider: string,
  userId: number,
  sessionHash: string,
): string {
  return [provider, String(userId), sessionHash].join(INIT_COOKIE_SEPARATOR);
}

export function assertValidLinkInitCookie(
  rawInit: string | undefined,
  provider: string,
  userId: number | undefined,
  sessionId: string | undefined,
): void {
  if (!rawInit || !userId || !sessionId) {
    throw new UnauthorizedException({
      code: OAUTH_LINK_ERROR_CODES.SESSION_MISMATCH,
      message: OAUTH_LINK_MESSAGES.SESSION_MISMATCH,
    });
  }

  const parts = rawInit.split(INIT_COOKIE_SEPARATOR);
  if (
    parts.length !== INIT_COOKIE_PARTS ||
    parts[0] !== provider ||
    Number(parts[1]) !== userId ||
    parts[2] !== hashOpaqueToken(sessionId)
  ) {
    throw new UnauthorizedException({
      code: OAUTH_LINK_ERROR_CODES.SESSION_MISMATCH,
      message: OAUTH_LINK_MESSAGES.SESSION_MISMATCH,
    });
  }
}

export function parsePendingLinkCookie(raw: string | undefined): ParsedPendingCookie {
  if (!raw) {
    throw new UnauthorizedException({
      code: OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND,
      message: OAUTH_LINK_MESSAGES.PENDING_NOT_FOUND,
    });
  }
  const parts = raw.split(OAUTH_LINK_COOKIE_SEPARATOR);
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new UnauthorizedException({
      code: OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND,
      message: OAUTH_LINK_MESSAGES.PENDING_NOT_FOUND,
    });
  }
  return { tokenHash: hashOpaqueToken(parts[0]), browserBindingHash: hashOpaqueToken(parts[1]) };
}

export function assertValidPendingLinkRow(
  row: OAuthLinkRequestRow | null,
  browserBindingHash: string,
): OAuthLinkRequestRow {
  if (!row || row.consumedAt !== null || row.browserBindingHash !== browserBindingHash) {
    throw new UnauthorizedException({
      code: OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND,
      message: OAUTH_LINK_MESSAGES.PENDING_NOT_FOUND,
    });
  }
  if (row.expiresAt <= new Date()) {
    throw new UnauthorizedException({
      code: OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED,
      message: OAUTH_LINK_MESSAGES.PENDING_EXPIRED,
    });
  }
  return row;
}

export function buildLinkUnauthorized(code: string, message: string): UnauthorizedException {
  return new UnauthorizedException({ code, message });
}

export function buildLinkBadRequest(code: string, message: string): BadRequestException {
  return new BadRequestException({ code, message });
}

export function assertVerifiedEmailUser(user: UserWithRole): void {
  if (user.emailVerifiedAt === null) {
    throw new ForbiddenException({
      code: OAUTH_LINK_ERROR_CODES.EMAIL_NOT_VERIFIED,
      message: OAUTH_LINK_MESSAGES.EMAIL_NOT_VERIFIED,
    });
  }
}
