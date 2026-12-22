import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { SOCKET_ERRORS } from '@/modules/realtime/constants/realtime.constants';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { createTestApp } from '@test/support/app';
import {
  COOKIE_HEADER,
  extractRefreshToken,
  getAuth,
  postAuth,
  refreshCookie,
  registerUser,
  sessionCookieHeader,
  validRegistration,
} from '@test/support/auth';
import { OpenSockets } from '@test/support/chat';
import { resetTestData } from '@test/support/database';
import {
  collectEvents,
  connectAppSocket,
  listenTestApp,
  roundTrip,
  waitForDisconnect,
} from '@test/support/sockets';

const SERVER_DISCONNECT = 'io server disconnect';
const TEST_EVENT = 'session:test';

describe('WebSocket server-side session revocation (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let baseUrl: string;
  const sockets = new OpenSockets();

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
    baseUrl = await listenTestApp(app);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterEach(() => {
    sockets.closeAll();
  });

  afterAll(async () => app.close());

  async function loginSession() {
    const res = await postAuth(app, AUTH_ROUTES.LOGIN)
      .send({ email: validRegistration.email, password: validRegistration.password })
      .expect(HttpStatus.OK);
    return { cookies: sessionCookieHeader(res), refreshToken: extractRefreshToken(res) };
  }

  it('should disconnect only the logged-out session sockets and keep independent session active with grace intact', async () => {
    const first = await registerUser(app);
    const second = await loginSession();
    const userId = first.body.user.userId as number;

    const a1 = await sockets.connect(baseUrl, first.cookies);
    const a2 = await sockets.connect(baseUrl, first.cookies);
    const b1 = await sockets.connect(baseUrl, second.cookies);
    const bEvents = collectEvents<{ seq: number }>(b1, TEST_EVENT);
    const aEvents = collectEvents<{ seq: number }>(a1, TEST_EVENT);
    const closedA = [waitForDisconnect(a1), waitForDisconnect(a2)];

    const bRotated = await postAuth(app, AUTH_ROUTES.REFRESH)
      .set(COOKIE_HEADER, refreshCookie(second.refreshToken))
      .expect(HttpStatus.OK);

    await postAuth(app, AUTH_ROUTES.LOGOUT)
      .set(COOKIE_HEADER, refreshCookie(first.refreshToken))
      .expect(HttpStatus.NO_CONTENT);

    await expect(Promise.all(closedA)).resolves.toEqual([SERVER_DISCONNECT, SERVER_DISCONNECT]);
    app.get(RealtimeEventsService).toUser(userId, TEST_EVENT, { seq: 1 });
    await roundTrip(b1);
    expect(b1.connected).toBe(true);
    expect(bEvents).toEqual([{ seq: 1 }]);
    expect(aEvents).toEqual([]);

    await expect(connectAppSocket(baseUrl, first.cookies)).rejects.toThrow(
      SOCKET_ERRORS.UNAUTHORIZED,
    );
    await getAuth(app, AUTH_ROUTES.ME)
      .set(COOKIE_HEADER, first.cookies)
      .expect(HttpStatus.UNAUTHORIZED);

    await postAuth(app, AUTH_ROUTES.REFRESH)
      .set(COOKIE_HEADER, refreshCookie(second.refreshToken))
      .expect(HttpStatus.OK);
    await postAuth(app, AUTH_ROUTES.REFRESH)
      .set(COOKIE_HEADER, refreshCookie(extractRefreshToken(bRotated)))
      .expect(HttpStatus.OK);
  });

  it('should preserve session identity across refresh and close all rotated-session sockets on logout', async () => {
    const first = await registerUser(app);
    const rotated = await postAuth(app, AUTH_ROUTES.REFRESH)
      .set(COOKIE_HEADER, refreshCookie(first.refreshToken))
      .expect(HttpStatus.OK);
    const rotatedCookies = sessionCookieHeader(rotated);
    const rotatedRefresh = extractRefreshToken(rotated);

    const sOld = await sockets.connect(baseUrl, first.cookies);
    const sNew = await sockets.connect(baseUrl, rotatedCookies);
    const closed = [waitForDisconnect(sOld), waitForDisconnect(sNew)];

    await postAuth(app, AUTH_ROUTES.LOGOUT)
      .set(COOKIE_HEADER, refreshCookie(rotatedRefresh))
      .expect(HttpStatus.NO_CONTENT);

    await expect(Promise.all(closed)).resolves.toEqual([SERVER_DISCONNECT, SERVER_DISCONNECT]);
    await expect(connectAppSocket(baseUrl, rotatedCookies)).rejects.toThrow(
      SOCKET_ERRORS.UNAUTHORIZED,
    );
    await postAuth(app, AUTH_ROUTES.LOGOUT)
      .set(COOKIE_HEADER, refreshCookie(rotatedRefresh))
      .expect(HttpStatus.NO_CONTENT);
    await postAuth(app, AUTH_ROUTES.LOGOUT).expect(HttpStatus.NO_CONTENT);
  });

  it('should prevent a revoked session from being restored under overlapping refresh and logout', async () => {
    const first = await registerUser(app);
    const [refreshRes, logoutRes] = await Promise.all([
      postAuth(app, AUTH_ROUTES.REFRESH).set(COOKIE_HEADER, refreshCookie(first.refreshToken)),
      postAuth(app, AUTH_ROUTES.LOGOUT).set(COOKIE_HEADER, refreshCookie(first.refreshToken)),
    ]);
    expect(logoutRes.status).toBe(HttpStatus.NO_CONTENT);
    expect([HttpStatus.OK, HttpStatus.UNAUTHORIZED]).toContain(refreshRes.status);

    await expect(connectAppSocket(baseUrl, first.cookies)).rejects.toThrow(
      SOCKET_ERRORS.UNAUTHORIZED,
    );
    if (refreshRes.status === HttpStatus.OK) {
      await expect(connectAppSocket(baseUrl, sessionCookieHeader(refreshRes))).rejects.toThrow(
        SOCKET_ERRORS.UNAUTHORIZED,
      );
    }
  });
});
