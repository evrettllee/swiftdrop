import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  AUTH_ERROR_MESSAGES,
  LOGIN_EMAIL_THROTTLE_LIMIT,
} from '@/modules/auth/constants/access.constants';
import { FORGOT_PASSWORD_EMAIL_THROTTLE_LIMIT } from '@/modules/auth/constants/password-links.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { createTestApp } from '@test/support/app';
import {
  postAuth,
  registerUser,
  UNKNOWN_EMAIL,
  validRegistration,
  WRONG_PASSWORD,
} from '@test/support/auth';
import { CLIENT_IP_HEADER } from '@test/support/constants';
import { resetTestData } from '@test/support/database';
import { nextClientIp } from '@test/support/http';
import { SECOND_CLIENT } from '@test/support/orders';

describe('Login email throttling isolation and normalization (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should share one bucket across email case and whitespace variations across IPs', async () => {
    await registerUser(app, validRegistration);
    const variants = ['ivan@example.com', '  IVAN@EXAMPLE.COM  ', 'IvAn@Example.com '];
    const statuses: number[] = [];

    for (let index = 0; index <= LOGIN_EMAIL_THROTTLE_LIMIT; index += 1) {
      const response = await postAuth(app, AUTH_ROUTES.LOGIN)
        .set(CLIENT_IP_HEADER, nextClientIp())
        .send({ email: variants[index % variants.length], password: WRONG_PASSWORD });
      statuses.push(response.status);
    }

    expect(statuses).toEqual([
      ...Array.from({ length: LOGIN_EMAIL_THROTTLE_LIMIT }, () => HttpStatus.UNAUTHORIZED),
      HttpStatus.TOO_MANY_REQUESTS,
    ]);
  });

  it('should keep unknown emails identical to existing ones and isolate recovery throttling', async () => {
    await registerUser(app, SECOND_CLIENT);

    for (let attempt = 0; attempt <= FORGOT_PASSWORD_EMAIL_THROTTLE_LIMIT; attempt += 1) {
      await postAuth(app, AUTH_ROUTES.FORGOT_PASSWORD)
        .set(CLIENT_IP_HEADER, nextClientIp())
        .send({ email: SECOND_CLIENT.email });
    }

    await postAuth(app, AUTH_ROUTES.LOGIN)
      .set(CLIENT_IP_HEADER, nextClientIp())
      .send({ email: SECOND_CLIENT.email, password: SECOND_CLIENT.password })
      .expect(HttpStatus.OK);

    const unknownStatuses: number[] = [];
    for (let attempt = 0; attempt <= LOGIN_EMAIL_THROTTLE_LIMIT; attempt += 1) {
      const response = await postAuth(app, AUTH_ROUTES.LOGIN)
        .set(CLIENT_IP_HEADER, nextClientIp())
        .send({ email: UNKNOWN_EMAIL, password: WRONG_PASSWORD });
      unknownStatuses.push(response.status);
      if (attempt < LOGIN_EMAIL_THROTTLE_LIMIT) {
        expect(response.body.message).toBe(AUTH_ERROR_MESSAGES.INVALID_CREDENTIALS);
      }
    }

    expect(unknownStatuses).toEqual([
      ...Array.from({ length: LOGIN_EMAIL_THROTTLE_LIMIT }, () => HttpStatus.UNAUTHORIZED),
      HttpStatus.TOO_MANY_REQUESTS,
    ]);
  });
});
