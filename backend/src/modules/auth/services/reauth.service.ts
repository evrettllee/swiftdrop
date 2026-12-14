import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { ReauthOperation } from '@/common/enums/reauth-operation.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { REAUTH_LOG_MESSAGES as LOG, REAUTH_MESSAGES } from '../constants/reauth.constants';
import type { ConfirmReauthDto, ReauthScopeDto } from '../dto/reauth.dto';
import { deliverReauthOtpMail, type VerificationMailDeps } from '../mail/verification-mail.sender';
import type { AuthenticatedRequest } from '../types/auth.types';
import { hashOpaqueToken } from '../utils/opaque-token';
import { consumeVerifiedReauthGrant, invalidateUserReauthTokens } from '../utils/reauth-queries';
import { confirmReauthOtpInTx, reauthOutcomeError } from '../utils/reauth-confirm-transactions';
import { issueReauthOtpInTx } from '../utils/reauth-transactions';
import { AuthCookiesService } from './auth-cookies.service';

export type ReauthChallengeResponse = {
  message: string;
  operation: ReauthOperation;
  expiresAt: string;
};

@Injectable()
export class ReauthService {
  private readonly logger = new Logger(ReauthService.name);
  private readonly mailDeps: VerificationMailDeps;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly config: ConfigService,
    private readonly mail: MailGateway,
    private readonly failures: ServiceFailuresService,
    private readonly cookies: AuthCookiesService,
  ) {
    this.mailDeps = {
      mail: this.mail,
      failures: this.failures,
      logger: this.logger,
      appUrl: this.config.get?.(ENV_KEYS.APP_URL),
    };
  }

  requestChallenge(
    userId: number,
    request: AuthenticatedRequest,
    dto: ReauthScopeDto,
  ): Promise<ReauthChallengeResponse> {
    return this.issueChallenge(userId, request, dto, false);
  }

  resendChallenge(
    userId: number,
    request: AuthenticatedRequest,
    dto: ReauthScopeDto,
  ): Promise<ReauthChallengeResponse> {
    return this.issueChallenge(userId, request, dto, true);
  }

  async confirmChallenge(
    userId: number,
    request: AuthenticatedRequest,
    response: Response,
    dto: ConfirmReauthDto,
  ): Promise<ReauthChallengeResponse> {
    const otpSecret = this.config.getOrThrow<string>(ENV_KEYS.OTP_HMAC_SECRET);
    const outcome = await this.db.transaction((tx) =>
      confirmReauthOtpInTx(tx, {
        otpSecret,
        userId,
        authSessionId: request.authSessionId,
        dto,
      }),
    );

    if (outcome.kind !== 'verified') {
      this.logger.log(`${LOG.CHALLENGE_REJECTED}: user ${userId}, ${outcome.kind}`);
      throw reauthOutcomeError(outcome);
    }

    this.cookies.setReauthGrant(response, outcome.grant);
    this.logger.log(`${LOG.CHALLENGE_CONFIRMED}: user ${userId}, ${outcome.operation}`);

    return {
      message: REAUTH_MESSAGES.CONFIRMED,
      operation: outcome.operation,
      expiresAt: outcome.expiresAt.toISOString(),
    };
  }

  consumeGrantInTx(
    tx: Transaction,
    params: {
      userId: number;
      sourceEmail: string;
      request: AuthenticatedRequest;
      operation: ReauthOperation;
      targetEmail?: string;
    },
  ): Promise<boolean> {
    const grant = this.cookies.getReauthGrant(params.request);
    if (!grant || !params.request.authSessionId) {
      return Promise.resolve(false);
    }

    return consumeVerifiedReauthGrant(tx, {
      userId: params.userId,
      grantHash: hashOpaqueToken(grant),
      sessionHash: hashOpaqueToken(params.request.authSessionId),
      sourceEmail: params.sourceEmail,
      operation: params.operation,
      targetEmail: params.targetEmail,
    });
  }

  invalidateAll(tx: Transaction, userId: number): Promise<void> {
    return invalidateUserReauthTokens(tx, userId);
  }

  private async issueChallenge(
    userId: number,
    request: AuthenticatedRequest,
    dto: ReauthScopeDto,
    isResend: boolean,
  ): Promise<ReauthChallengeResponse> {
    const otpSecret = this.config.getOrThrow<string>(ENV_KEYS.OTP_HMAC_SECRET);
    const { recipient, issued, operation } = await this.db.transaction((tx) =>
      issueReauthOtpInTx(tx, {
        otpSecret,
        userId,
        authSessionId: request.authSessionId,
        dto,
        isResend,
      }),
    );

    await deliverReauthOtpMail(this.mailDeps, recipient, issued, operation, LOG.MAIL_FAILED);
    this.logger.log(`${LOG.CHALLENGE_ISSUED}: user ${userId}, ${operation}`);

    return {
      message: REAUTH_MESSAGES.CODE_SENT,
      operation,
      expiresAt: issued.expiresAt.toISOString(),
    };
  }
}
