import { Logger } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { ROLE } from '@/common/enums/role.enum';
import { LOCATION_UPDATE_REJECTIONS } from '@/modules/couriers/constants/courier-location.constants';
import { CourierLocationEventsService } from '@/modules/couriers/services/courier-location-events.service';
import { CourierLocationService } from '@/modules/couriers/services/courier-location.service';
import type { LocationAck } from '@/modules/couriers/types/courier-location.types';
import {
  APP_SOCKET_NAMESPACE,
  ORDER_JOIN_REJECTIONS,
  SOCKET_MAX_PAYLOAD_BYTES,
  SOCKET_PATH,
  SOCKET_PING_INTERVAL_MS,
  SOCKET_PING_TIMEOUT_MS,
} from '../constants/realtime.constants';
import { SOCKET_EVENTS } from '../constants/socket-events.constants';
import { OrderRoomsService } from '../services/order-rooms.service';
import { RealtimeEventsService } from '../services/realtime-events.service';
import { SocketAdmissionService } from '../services/socket-admission.service';
import { SocketAuthService } from '../services/socket-auth.service';
import { SocketSessionTimersService } from '../services/socket-session-timers.service';
import { TicketRoomsService } from '../services/ticket-rooms.service';
import type { AppSocketData, CourierSocketData, OrderJoinAck } from '../types/realtime.types';
import { SocketAdmissionGate } from '../utils/socket-admission-gate';
import { closeAfterAnswer } from '../utils/socket-close';
import { joinAuthorizedRooms } from '../utils/socket-data';
import { admitInHandshake } from '../utils/socket-handshake';
import { toStaffCourierLocation } from '../utils/staff-courier-event';

@SkipThrottle()
@WebSocketGateway({
  path: SOCKET_PATH,
  namespace: APP_SOCKET_NAMESPACE,
  serveClient: false,
  pingInterval: SOCKET_PING_INTERVAL_MS,
  pingTimeout: SOCKET_PING_TIMEOUT_MS,
  maxHttpBufferSize: SOCKET_MAX_PAYLOAD_BYTES,
})
export class AppGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(AppGateway.name);
  private readonly admissionGate = new SocketAdmissionGate();

  constructor(
    private readonly admission: SocketAdmissionService,
    private readonly socketAuth: SocketAuthService,
    private readonly locations: CourierLocationService,
    private readonly orderRooms: OrderRoomsService,
    private readonly sessionTimers: SocketSessionTimersService,
    private readonly locationEvents: CourierLocationEventsService,
    private readonly events: RealtimeEventsService,
    private readonly ticketRooms: TicketRoomsService,
  ) {}

  afterInit(namespace: Namespace): void {
    this.events.attach(namespace);
    admitInHandshake(namespace, (socket) => this.admission.admit(socket));
  }

  async handleConnection(socket: Socket): Promise<void> {
    const data = socket.data as AppSocketData;
    const ready = await this.admissionGate.begin(
      socket,
      joinAuthorizedRooms(socket, data, () => this.socketAuth.verifyAndClearPendingSession(socket)),
    );
    if (!ready) return this.cleanupSocket(socket);

    this.sessionTimers.schedule(socket, data.sessionExpiresAtMs);
    if (!socket.connected) return this.cleanupSocket(socket);

    this.logger.log(`User ${data.userId} (${data.role}) connected`);
  }

  handleDisconnect(socket: Socket): void {
    this.cleanupSocket(socket);
  }

  @SubscribeMessage(SOCKET_EVENTS.ORDER_JOIN)
  async joinOrder(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<OrderJoinAck> {
    return (await this.admissionGate.wait(socket))
      ? this.orderRooms.join(socket, body)
      : { ok: false, reason: ORDER_JOIN_REJECTIONS.SESSION_EXPIRED };
  }

  @SubscribeMessage(SOCKET_EVENTS.ORDER_LEAVE)
  async leaveOrder(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown): Promise<void> {
    if (await this.admissionGate.wait(socket)) await this.orderRooms.leave(socket, body);
  }

  @SubscribeMessage(SOCKET_EVENTS.TICKET_JOIN)
  async joinTicket(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<OrderJoinAck> {
    return (await this.admissionGate.wait(socket))
      ? this.ticketRooms.join(socket, body)
      : { ok: false, reason: ORDER_JOIN_REJECTIONS.SESSION_EXPIRED };
  }

  @SubscribeMessage(SOCKET_EVENTS.TICKET_LEAVE)
  async leaveTicket(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    if (await this.admissionGate.wait(socket)) await this.ticketRooms.leave(socket, body);
  }

  @SubscribeMessage(SOCKET_EVENTS.LOCATION_UPDATE)
  async updateLocation(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<LocationAck> {
    if (!(await this.admissionGate.wait(socket))) {
      return { ok: false, reason: LOCATION_UPDATE_REJECTIONS.UNAUTHORIZED };
    }
    const data = socket.data as AppSocketData;
    return data.role === ROLE.COURIER
      ? this.shareLocation(socket, data, body)
      : { ok: false, reason: LOCATION_UPDATE_REJECTIONS.FORBIDDEN };
  }

  private cleanupSocket(socket: Socket): void {
    this.admissionGate.clear(socket);
    this.sessionTimers.clear(socket.id);
  }

  private async shareLocation(
    socket: Socket,
    data: CourierSocketData,
    body: unknown,
  ): Promise<LocationAck> {
    const { ack, event, saved } = await this.locations.update(data, body);
    if (!ack.ok && ack.reason === LOCATION_UPDATE_REJECTIONS.UNAUTHORIZED) closeAfterAnswer(socket);
    if (event) {
      setImmediate(() => {
        this.events.toOrder(event.orderId, SOCKET_EVENTS.COURIER_LOCATION, event, {
          exceptCourierProfileId: data.courierProfileId,
        });
        this.locationEvents.publish(event);
      });
    }
    if (saved) {
      setImmediate(() =>
        this.events.toStaff(SOCKET_EVENTS.STAFF_COURIER_LOCATION, toStaffCourierLocation(saved)),
      );
    }
    return ack;
  }
}
