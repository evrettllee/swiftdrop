import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import type { Database, Transaction } from '@/database/database.module';
import type { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { queueDatabase } from '@test/support/queue-database';
import { REAUTH_TTL_MS } from '../constants/reauth.constants';
import type { AuthenticatedRequest } from '../types/auth.types';
import { hashOpaqueToken } from '../utils/opaque-token';
import { computeReauthOtpDigest } from '../utils/otp';
import type { AuthCookiesService } from './auth-cookies.service';
import { ReauthService } from './reauth.service';

const NOW_MS = 1_796_000_000_000;
const SECRET = 'unit-test-otp-hmac-secret-32-chars';
const SESSION_ID = 'session-alpha-1';
const oauthUser = {
  userId: 5,
  email: 'oauth@example.com',
  firstName: 'Анна',
  passwordHash: null,
  emailVerifiedAt: new Date(NOW_MS - 10_000),
  isBlocked: false,
  deletedAt: null,
};

describe('ReauthService', () => {
  const config = { getOrThrow: jest.fn(() => SECRET) };
  const mail = { send: jest.fn() };
  const failures = { record: jest.fn() };
  const cookies = { setReauthGrant: jest.fn(), getReauthGrant: jest.fn() };

  function makeService(rows: unknown[][]) {
    const fake = queueDatabase(rows);
    const db = {
      transaction: <T>(cb: (tx: Transaction) => Promise<T>) => cb(fake.tx),
    } as unknown as Database;

    return {
      fake,
      service: new ReauthService(
        db,
        config as unknown as ConfigService,
        mail as unknown as MailGateway,
        failures as unknown as ServiceFailuresService,
        cookies as unknown as AuthCookiesService,
      ),
    };
  }

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW_MS);
    mail.send.mockReset().mockResolvedValue(undefined);
    failures.record.mockReset().mockResolvedValue(undefined);
    cookies.setReauthGrant.mockReset();
    cookies.getReauthGrant.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should send OTP to existing verified email for OAuth-only user and reject password users', async () => {
    const req = { authSessionId: SESSION_ID } as AuthenticatedRequest;
    const { service } = makeService([[oauthUser], [{ oauthId: 1 }], [], [], [], [], []]);

    const res = await service.requestChallenge(5, req, {
      operation: REAUTH_OPERATION.SET_PASSWORD,
    });
    expect(res.operation).toBe(REAUTH_OPERATION.SET_PASSWORD);
    expect(mail.send).toHaveBeenCalledWith(expect.objectContaining({ to: oauthUser.email }));

    const pwdService = makeService([[{ ...oauthUser, passwordHash: 'hashed' }]]).service;
    await expect(
      pwdService.requestChallenge(5, req, { operation: REAUTH_OPERATION.SET_PASSWORD }),
    ).rejects.toThrow(BadRequestException);

    const unverifiedService = makeService([[{ ...oauthUser, emailVerifiedAt: null }]]).service;
    await expect(
      unverifiedService.requestChallenge(5, req, { operation: REAUTH_OPERATION.SET_PASSWORD }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should verify matching session-bound OTP, issue grant cookie, and reject session/scope mismatch or wrong code', async () => {
    const challengeSalt = '0123456789abcdef0123456789abcdef';
    const sessionHash = hashOpaqueToken(SESSION_ID);
    const otpHash = computeReauthOtpDigest(SECRET, {
      userId: 5,
      sourceEmail: oauthUser.email,
      sessionHash,
      operation: REAUTH_OPERATION.END_SESSIONS,
      targetEmail: null,
      challengeSalt,
      code: '004219',
    });
    const activeRow = {
      reauthTokenId: 9,
      userId: 5,
      operation: REAUTH_OPERATION.END_SESSIONS,
      sourceEmail: oauthUser.email,
      targetEmail: null,
      sessionHash,
      challengeSalt,
      otpHash,
      failedAttempts: 0,
      expiresAt: new Date(NOW_MS + REAUTH_TTL_MS),
    };

    const ok = makeService([[oauthUser], [{ oauthId: 1 }], [activeRow], []]);
    await expect(
      ok.service.confirmChallenge(
        5,
        { authSessionId: SESSION_ID } as AuthenticatedRequest,
        {} as Response,
        { operation: REAUTH_OPERATION.END_SESSIONS, code: '004219' },
      ),
    ).resolves.toMatchObject({ operation: REAUTH_OPERATION.END_SESSIONS });
    expect(cookies.setReauthGrant).toHaveBeenCalledTimes(1);

    const wrongSession = makeService([[oauthUser], [{ oauthId: 1 }], [activeRow]]);
    await expect(
      wrongSession.service.confirmChallenge(
        5,
        { authSessionId: 'different-session' } as AuthenticatedRequest,
        {} as Response,
        { operation: REAUTH_OPERATION.END_SESSIONS, code: '004219' },
      ),
    ).rejects.toThrow(ForbiddenException);

    const wrongCode = makeService([[oauthUser], [{ oauthId: 1 }], [activeRow], []]);
    await expect(
      wrongCode.service.confirmChallenge(
        5,
        { authSessionId: SESSION_ID } as AuthenticatedRequest,
        {} as Response,
        { operation: REAUTH_OPERATION.END_SESSIONS, code: '999999' },
      ),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('should record failure and throw 503 when OTP mail delivery fails', async () => {
    mail.send.mockRejectedValue(new Error('EAUTH'));
    const { service } = makeService([[oauthUser], [{ oauthId: 1 }], [], [], [], [], []]);

    await expect(
      service.requestChallenge(5, { authSessionId: SESSION_ID } as AuthenticatedRequest, {
        operation: REAUTH_OPERATION.SET_PASSWORD,
      }),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(failures.record).toHaveBeenCalled();
  });
});
