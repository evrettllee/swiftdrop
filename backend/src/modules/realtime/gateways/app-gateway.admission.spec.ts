import type { Socket } from 'socket.io';
import { ROLE } from '@/common/enums/role.enum';
import { LOCATION_UPDATE_REJECTIONS } from '@/modules/couriers/constants/courier-location.constants';
import type { CourierLocationEventsService } from '@/modules/couriers/services/courier-location-events.service';
import type { CourierLocationService } from '@/modules/couriers/services/courier-location.service';
import { ORDER_JOIN_REJECTIONS, sessionRoom } from '../constants/realtime.constants';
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

function makeData(role: AppSocketData['role']): AppSocketData {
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

describe('AppGateway admission ordering', () => {
  const update = jest.fn();
  const schedule = jest.fn();
  const clear = jest.fn();
  const orderJoin = jest.fn();
  const orderLeave = jest.fn();
  const ticketJoin = jest.fn();
  const ticketLeave = jest.fn();
  const verifyAndClearPendingSession = jest.fn();
  const gateway = new AppGateway(
    {} as SocketAdmissionService,
    { verifyAndClearPendingSession } as unknown as SocketAuthService,
    { update } as unknown as CourierLocationService,
    { join: orderJoin, leave: orderLeave } as unknown as OrderRoomsService,
    { schedule, clear } as unknown as SocketSessionTimersService,
    {} as CourierLocationEventsService,
    {} as RealtimeEventsService,
    { join: ticketJoin, leave: ticketLeave } as unknown as TicketRoomsService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    verifyAndClearPendingSession.mockResolvedValue(true);
  });

  function makeSocket(role: AppSocketData['role'], join = jest.fn(() => Promise.resolve())) {
    const disconnect = jest.fn();
    return {
      socket: {
        id: 'socket',
        connected: true,
        data: makeData(role),
        join,
        disconnect,
      } as unknown as Socket,
      disconnect,
      join,
    };
  }

  it('should not join business rooms when session became revoked during admission', async () => {
    verifyAndClearPendingSession.mockResolvedValue(false);
    const { socket, disconnect, join } = makeSocket(ROLE.MANAGER);

    await gateway.handleConnection(socket);

    expect(join.mock.calls).toEqual([[sessionRoom(SESSION_KEY)]]);
    expect(disconnect).toHaveBeenCalledWith(true);
    expect(schedule).not.toHaveBeenCalled();
    expect(clear).toHaveBeenCalledWith('socket');
    await expect(gateway.joinOrder(socket, { orderId: 1 })).resolves.toEqual({
      ok: false,
      reason: ORDER_JOIN_REJECTIONS.SESSION_EXPIRED,
    });
    expect(orderJoin).not.toHaveBeenCalled();
  });

  it('should refuse events from a socket before admission completes', async () => {
    const { socket } = makeSocket(ROLE.COURIER);

    await expect(gateway.joinOrder(socket, { orderId: 1 })).resolves.toEqual({
      ok: false,
      reason: ORDER_JOIN_REJECTIONS.SESSION_EXPIRED,
    });
    await expect(gateway.joinTicket(socket, { ticketId: 1 })).resolves.toEqual({
      ok: false,
      reason: ORDER_JOIN_REJECTIONS.SESSION_EXPIRED,
    });
    await expect(gateway.leaveOrder(socket, { orderId: 1 })).resolves.toBeUndefined();
    await expect(gateway.leaveTicket(socket, { ticketId: 1 })).resolves.toBeUndefined();
    await expect(
      gateway.updateLocation(socket, { latitude: 53.9, longitude: 27.56 }),
    ).resolves.toEqual({
      ok: false,
      reason: LOCATION_UPDATE_REJECTIONS.UNAUTHORIZED,
    });
    expect(orderJoin).not.toHaveBeenCalled();
    expect(ticketJoin).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('should not admit or schedule timer when socket disconnects while joining business rooms', async () => {
    const target = {
      id: 'socket',
      connected: true,
      data: makeData(ROLE.CLIENT),
      join: jest.fn(async (rooms: string | string[]) => {
        if (Array.isArray(rooms)) {
          target.connected = false;
        }
      }),
      disconnect: jest.fn(),
    };

    await gateway.handleConnection(target as unknown as Socket);

    expect(schedule).not.toHaveBeenCalled();
    expect(clear).toHaveBeenCalledWith('socket');
    await expect(gateway.joinOrder(target as unknown as Socket, { orderId: 1 })).resolves.toEqual({
      ok: false,
      reason: ORDER_JOIN_REJECTIONS.SESSION_EXPIRED,
    });
  });
});
