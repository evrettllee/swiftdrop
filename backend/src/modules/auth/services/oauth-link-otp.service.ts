import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerException, ThrottlerStorage } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { withLockConflict } from '@/common/database/lock-conflict';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { UsersService } from '@/modules/users/services/users.service';
import {
  OAUTH_LINK_EMAIL_THROTTLE,
  OAUTH_LINK_LOG_MESSAGES as LOG,
  OAUTH_LINK_MESSAGES,
} from '../constants/oauth-link.constants';
import type { AuthResult } from '../types/auth.types';
import { enforceEmailThrottle } from '../utils/email-throttle';
import { buildLinkUnauthorized, parsePendingLinkCookie } from '../utils/oauth-link-cookie';
import { deliverLinkOtpOrClear } from '../utils/oauth-link-mail';
import {
  assertOtpRequestReadyInTx,
  saveNewLinkOtpInTx,
  verifyLinkOtpOrRecordFailure,
  type IssuedLinkOtp,
} from '../utils/oauth-link-otp';
import {
  assertClientEligibleForOAuthLink,
  lockActiveLinkAndUserInTx,
  lockOAuthLinkRequestById,
  type OAuthLinkRequestRow,
} from '../utils/oauth-link-transactions';
import { AuthCookiesService } from './auth-cookies.service';
import { OAuthLinkCompletionService, type LinkOutcome } from './oauth-link-completion.service';

export type OAuthLinkOtpResponse = {
  message: string;
  expiresAt: string;
  otpSentAt: string;
  resendAvailableAt: string;
};

type LinkFailure = { ok: false; code: string; message: string };
type IssueTxResult = { ok: true; issued: IssuedLinkOtp } | LinkFailure;

@Injectable()
export class OAuthLinkOtpService {
  private readonly logger = new Logger(OAuthLinkOtpService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ThrottlerStorage) private readonly throttlerStorage: ThrottlerStorage,
    private readonly config: ConfigService,
    private readonly usersService: UsersService,
    private readonly authCookies: AuthCookiesService,
    private readonly completion: OAuthLinkCompletionService,
    private readonly mail: MailGateway,
    private readonly failures: ServiceFailuresService,
  ) {}

  private async initialIssueInTx(tx: Transaction, id: number, secret: string) {
    const row = await lockOAuthLinkRequestById(tx, id);
    const done = row && (row.otpHash !== null || row.otpSentAt !== null);
    if (!row || row.consumedAt !== null || row.expiresAt <= new Date() || done) return null;
    const user = assertClientEligibleForOAuthLink(
      await this.usersService.lockActiveById(row.userId, tx),
    );
    return this.issuePair(tx, row, user, secret);
  }

  async deliverInitialOtpBestEffort(linkRequestId: number): Promise<void> {
    const secret = this.config.getOrThrow<string>(ENV_KEYS.OTP_HMAC_SECRET);
    let outcome: IssueTxResult | null = null;
    try {
      outcome = await this.db.transaction((tx) => this.initialIssueInTx(tx, linkRequestId, secret));
    } catch (error) {
      if (!(error instanceof ThrottlerException)) throw error;
      this.logger.warn(`${LOG.INITIAL_OTP_THROTTLED}: request ${linkRequestId}`);
    }
    if (outcome?.ok && !(await this.send(outcome.issued))) {
      this.logger.warn(`${LOG.INITIAL_OTP_FAILED}: request ${linkRequestId}`);
    }
  }

  async requestOtp(request: Request): Promise<OAuthLinkOtpResponse> {
    const creds = parsePendingLinkCookie(this.authCookies.getOAuthLinkPending(request));
    const secret = this.config.getOrThrow<string>(ENV_KEYS.OTP_HMAC_SECRET);
    const outcome = await this.db.transaction(async (tx): Promise<IssueTxResult> => {
      const locked = await lockActiveLinkAndUserInTx(tx, creds, (id, t) =>
        this.usersService.lockActiveById(id, t),
      );
      return locked.ok ? this.issuePair(tx, locked.row, locked.user, secret) : locked;
    });
    if (!outcome.ok) throw buildLinkUnauthorized(outcome.code, outcome.message);
    if (!(await this.send(outcome.issued))) {
      throw new ServiceUnavailableException(OAUTH_LINK_MESSAGES.OTP_DELIVERY_FAILED);
    }
    return {
      message: OAUTH_LINK_MESSAGES.OTP_SENT,
      expiresAt: outcome.issued.expiresAt.toISOString(),
      otpSentAt: outcome.issued.otpSentAt.toISOString(),
      resendAvailableAt: outcome.issued.resendAvailableAt.toISOString(),
    };
  }

  async confirmWithOtp(request: Request, response: Response, code: string): Promise<AuthResult> {
    const creds = parsePendingLinkCookie(this.authCookies.getOAuthLinkPending(request));
    const secret = this.config.getOrThrow<string>(ENV_KEYS.OTP_HMAC_SECRET);
    const outcome = await withLockConflict(
      () =>
        this.db.transaction(async (tx): Promise<LinkOutcome | LinkFailure> => {
          const locked = await lockActiveLinkAndUserInTx(tx, creds, (id, t) =>
            this.usersService.lockActiveById(id, t),
          );
          if (!locked.ok) return locked;
          const check = await verifyLinkOtpOrRecordFailure(
            tx,
            locked.row,
            locked.user,
            secret,
            code,
          );
          return check.matched
            ? this.completion.completeInTx(tx, locked.row, locked.user)
            : { ok: false as const, code: check.code, attemptsLeft: check.attemptsLeft };
        }),
      OAUTH_LINK_MESSAGES.PENDING_NOT_FOUND,
    );
    if (!outcome.ok && 'message' in outcome) {
      this.authCookies.clearOAuthLinkPending(response);
      throw buildLinkUnauthorized(outcome.code, outcome.message);
    }
    return this.completion.finalize(response, outcome);
  }

  private async issuePair(
    tx: Transaction,
    row: OAuthLinkRequestRow,
    user: Parameters<typeof saveNewLinkOtpInTx>[2],
    secret: string,
  ): Promise<IssueTxResult> {
    const now = new Date();
    const ready = await assertOtpRequestReadyInTx(tx, row, user, now);
    if (!ready.ok) return ready;
    await enforceEmailThrottle(this.throttlerStorage, user.email, OAUTH_LINK_EMAIL_THROTTLE);
    return { ok: true, issued: await saveNewLinkOtpInTx(tx, row, user, secret, now) };
  }

  private send(issued: IssuedLinkOtp): Promise<boolean> {
    const deps = {
      db: this.db,
      mail: this.mail,
      failures: this.failures,
      config: this.config,
      logger: this.logger,
    };
    return deliverLinkOtpOrClear(deps, issued);
  }
}
