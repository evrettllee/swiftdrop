import type { Socket } from 'socket.io';
import { ROLE } from '@/common/enums/role.enum';
import { LOCATION_UPDATE_REJECTIONS } from '@/modules/couriers/constants/courier-location.constants';
import type { CourierLocationEventsService } from '@/modules/couriers/services/courier-location-events.service';
import type { CourierLocationService } from '@/modules/couriers/services/courier-location.service';
import { courierRoom, sessionRoom, STAFF_ROOM, userRoom } from '../constants/realtime.constants';
import type { OrderRoomsService } from '../services/order-rooms.service';
import type { RealtimeEventsService } from '../services/realtime-events.service';
import type { SocketAdmissionService } from '../services/socket-admission.service';
import type { SocketAuthService } from '../services/socket-auth.service';
import type { SocketSessionTimersService } from '../services/socket-session-timers.service';
import type { TicketRoomsService } from '../services/ticket-rooms.service';
import type { AppSocketData } from '../types/realtime.types';
import { AppGateway } from './app.gateway';

const USER_ID = 7;
const SESSION_KEY = 'opaque-session-key';
const COURIER_PROFILE_ID = 3;

function socketData(role: AppSocketData['role']): AppSocketData {
  const common = {
    userId: USER_ID,
    sessionKey: SESSION_KEY,
    sessionExpiresAtMs: Date.now() + 60_000,
    orderJoinAttemptsMs: [],
  };

  return role === ROLE.COURIER
    ? { ...common, role, courierProfileId: COURIER_PROFILE_ID, lastLocationAtMs: null }
    : ({ ...common, role } as AppSocketData);
}

describe('AppGateway', () => {
  const update = jest.fn();
  const schedule = jest.fn();
  const clear = jest.fn();
  const verifyAndClearPendingSession = jest.fn();
  const gateway = new AppGateway(
    {} as SocketAdmissionService,
    { verifyAndClearPendingSession } as unknown as SocketAuthService,
    { update } as unknown as CourierLocationService,
    {} as OrderRoomsService,
    { schedule, clear } as unknown as SocketSessionTimersService,
    {} as CourierLocationEventsService,
    {} as RealtimeEventsService,
    {} as TicketRoomsService,
  );

  beforeEach(() => {
    schedule.mockClear();
    clear.mockClear();
    update.mockClear();
    verifyAndClearPendingSession.mockReset().mockResolvedValue(true);
  });

  function makeSocket(role: AppSocketData['role'], join = jest.fn(() => Promise.resolve())) {
    return {
      id: 'socket',
      connected: true,
      data: socketData(role),
      join,
      disconnect: jest.fn(),
    } as unknown as Socket;
  }

  async function roomsJoinedBy(role: AppSocketData['role']): Promise<unknown[]> {
    const join = jest.fn(() => Promise.resolve());
    await gateway.handleConnection(makeSocket(role, join));
    return join.mock.calls;
  }

  it('should put a client into their session room before joining user room', async () => {
    await expect(roomsJoinedBy(ROLE.CLIENT)).resolves.toEqual([
      [sessionRoom(SESSION_KEY)],
      [[userRoom(USER_ID)]],
    ]);
  });

  it('should put a courier into their session room before user and courier rooms', async () => {
    await expect(roomsJoinedBy(ROLE.COURIER)).resolves.toEqual([
      [sessionRoom(SESSION_KEY)],
      [[userRoom(USER_ID), courierRoom(COURIER_PROFILE_ID)]],
    ]);
  });

  it('should put a manager into their session room before user and staff rooms', async () => {
    await expect(roomsJoinedBy(ROLE.MANAGER)).resolves.toEqual([
      [sessionRoom(SESSION_KEY)],
      [[userRoom(USER_ID), STAFF_ROOM]],
    ]);
  });

  it('should put an admin into their session room before user room', async () => {
    await expect(roomsJoinedBy(ROLE.ADMIN)).resolves.toEqual([
      [sessionRoom(SESSION_KEY)],
      [[userRoom(USER_ID)]],
    ]);
  });

  it.each([ROLE.CLIENT, ROLE.MANAGER, ROLE.ADMIN])(
    'should refuse a position from an admitted %s socket without reading it',
    async (role) => {
      const socket = makeSocket(role);
      await gateway.handleConnection(socket);

      await expect(
        gateway.updateLocation(socket, { latitude: 53.9, longitude: 27.56 }),
      ).resolves.toEqual({
        ok: false,
        reason: LOCATION_UPDATE_REJECTIONS.FORBIDDEN,
      });
      expect(update).not.toHaveBeenCalled();
    },
  );
});
