import { ROLE, type RoleName } from '@/common/enums/role.enum';
import type { SocketSession } from '../types/realtime.types';
import { buildSocketData, isStaffSocket } from './socket-data';

const USER_ID = 7;
const SESSION_KEY = 'opaque-session-key';
const COURIER_PROFILE_ID = 42;
const EXPIRES_AT_MS = 1_000_000;

function session(role: RoleName): SocketSession {
  return {
    user: {
      userId: USER_ID,
      firstName: 'Анна',
      lastName: 'Ковалёва',
      email: 'anna@example.com',
      phone: null,
      role,
      emailVerified: true,
      avatarUrl: null,
    },
    expiresAtMs: EXPIRES_AT_MS,
    sessionId: 'raw-sid',
    sessionKey: SESSION_KEY,
    issuedAt: 100,
  };
}

describe('buildSocketData', () => {
  let findCourierProfileId: jest.Mock<Promise<number>, [number]>;

  beforeEach(() => {
    findCourierProfileId = jest
      .fn<Promise<number>, [number]>()
      .mockResolvedValue(COURIER_PROFILE_ID);
  });

  it('should keep the courier profile, opaque sessionKey, and no raw sessionId', async () => {
    const data = await buildSocketData(session(ROLE.COURIER), findCourierProfileId);

    expect(data).toEqual({
      role: ROLE.COURIER,
      userId: USER_ID,
      sessionKey: SESSION_KEY,
      courierProfileId: COURIER_PROFILE_ID,
      sessionExpiresAtMs: EXPIRES_AT_MS,
      orderJoinAttemptsMs: [],
      lastLocationAtMs: null,
    });
    expect(data).not.toHaveProperty('sessionId');
    expect(findCourierProfileId).toHaveBeenCalledWith(USER_ID);
  });

  it('should keep only the user, opaque sessionKey, and session end when a client connects', async () => {
    const data = await buildSocketData(session(ROLE.CLIENT), findCourierProfileId);

    expect(data).toEqual({
      role: ROLE.CLIENT,
      userId: USER_ID,
      sessionKey: SESSION_KEY,
      sessionExpiresAtMs: EXPIRES_AT_MS,
      orderJoinAttemptsMs: [],
    });
    expect(findCourierProfileId).not.toHaveBeenCalled();
  });

  it.each([
    [ROLE.MANAGER, true],
    [ROLE.ADMIN, false],
  ])('should admit a %s with staff %s when they connect', async (role, isStaff) => {
    const data = await buildSocketData(session(role), findCourierProfileId);

    expect(data).toEqual({
      role,
      userId: USER_ID,
      sessionKey: SESSION_KEY,
      sessionExpiresAtMs: EXPIRES_AT_MS,
      orderJoinAttemptsMs: [],
    });
    expect(data && isStaffSocket(data)).toBe(isStaff);
    expect(findCourierProfileId).not.toHaveBeenCalled();
  });

  it('should refuse the socket when the role is unknown', async () => {
    const data = await buildSocketData(session('guest' as RoleName), findCourierProfileId);

    expect(data).toBeNull();
  });
});

describe('isStaffSocket', () => {
  it.each([
    [ROLE.CLIENT, false],
    [ROLE.COURIER, false],
    [ROLE.MANAGER, true],
    [ROLE.ADMIN, false],
  ])('should tell whether a %s socket is staff: %s', async (role, isStaff) => {
    const data = await buildSocketData(session(role), () => Promise.resolve(COURIER_PROFILE_ID));

    expect(data && isStaffSocket(data)).toBe(isStaff);
  });
});
