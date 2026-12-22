import { ROLE } from '@/common/enums/role.enum';
import type { Socket } from 'socket.io';
import {
  courierRoom,
  sessionRoom,
  STAFF_ROLES,
  STAFF_ROOM,
  userRoom,
} from '../constants/realtime.constants';
import type {
  AppSocketData,
  ParticipantSocketData,
  SocketSession,
  StaffRole,
  StaffSocketData,
} from '../types/realtime.types';

const staffRoles = new Set<string>(STAFF_ROLES);

function isStaffRole(role: string): role is StaffRole {
  return staffRoles.has(role);
}

export function isStaffSocket(data: AppSocketData): data is StaffSocketData {
  return isStaffRole(data.role);
}

export function isParticipantSocket(data: AppSocketData): data is ParticipantSocketData {
  return data.role === ROLE.CLIENT || data.role === ROLE.COURIER;
}

export function businessRoomsOnConnect(data: AppSocketData): string[] {
  const rooms = [userRoom(data.userId)];

  if (data.role === ROLE.COURIER) {
    rooms.push(courierRoom(data.courierProfileId));
  } else if (isStaffSocket(data)) {
    rooms.push(STAFF_ROOM);
  }

  return rooms;
}

export async function joinAuthorizedRooms(
  socket: Socket,
  data: AppSocketData,
  verifyPending: () => Promise<boolean>,
): Promise<boolean> {
  await socket.join(sessionRoom(data.sessionKey));
  if (!socket.connected) return false;

  const stillActive = await verifyPending();
  if (!stillActive || !socket.connected) {
    socket.disconnect(true);
    return false;
  }

  await socket.join(businessRoomsOnConnect(data));
  return socket.connected;
}

// What a socket keeps about who opened it, or null when the role may not open one. The courier
// profile is looked up only for a courier.
export async function buildSocketData(
  session: SocketSession,
  findCourierProfileId: (userId: number) => Promise<number>,
): Promise<AppSocketData | null> {
  const { user, expiresAtMs, sessionKey } = session;
  const common = {
    userId: user.userId,
    sessionKey,
    sessionExpiresAtMs: expiresAtMs,
    orderJoinAttemptsMs: [],
  };
  let data: AppSocketData | null = null;

  if (user.role === ROLE.COURIER) {
    data = {
      ...common,
      role: ROLE.COURIER,
      courierProfileId: await findCourierProfileId(user.userId),
      lastLocationAtMs: null,
    };
  } else if (user.role === ROLE.CLIENT) {
    data = { ...common, role: ROLE.CLIENT };
  } else if (isStaffRole(user.role)) {
    data = { ...common, role: user.role };
  } else if (user.role === ROLE.ADMIN) {
    data = { ...common, role: ROLE.ADMIN };
  }

  return data;
}
