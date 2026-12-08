import { TICKET_TOPIC_LABELS } from '@/entities/support-ticket';
import { STAFF_VEHICLE_LABELS } from '@/entities/courier';
import type { CourierVehicle } from '@/shared/api';
import { elapsedMsBetween, formatElapsedFromMs, formatTime } from '@/shared/lib/format';
import type { StaffOrderTarget } from '@/features/manager-order-actions';
import {
  type ManagerOrderActions,
  type ManagerOrderCourier,
  type ManagerOrderDetails,
  type ManagerOrderOffer,
  type ManagerOrderTicket,
  SUPPORT_TICKET_STATUS,
} from '@/shared/staff-api';
import { ACTOR_LABELS, OFFERS_TEXTS, TICKET_TEXTS } from '../config/texts';
import { secondsToMinutes } from './minutes';

export function toActionTarget(order: ManagerOrderDetails): StaffOrderTarget {
  return {
    orderId: order.id,
    status: order.status,
    courier: order.courier === null ? null : { id: order.courier.id, name: order.courier.name },
    price: order.pricing.price,
    paymentState: order.payment.state,
    parcelWeightKg: order.parcel.weight,
  };
}

export function hasActions(actions: ManagerOrderActions): boolean {
  return Object.values(actions).some(Boolean);
}

export function toCourierVehicle(
  vehicle: NonNullable<ManagerOrderCourier['vehicle']>,
): CourierVehicle {
  return {
    type: vehicle.type,
    brand: vehicle.brand,
    model: vehicle.model,
    licensePlate: vehicle.plate,
  };
}

export function offerVehicleLabel(offer: ManagerOrderOffer): string | null {
  return offer.courier.vehicleType === null
    ? null
    : STAFF_VEHICLE_LABELS[offer.courier.vehicleType];
}

export function offerPickupText(offer: ManagerOrderOffer): string {
  return OFFERS_TEXTS.minutes(secondsToMinutes(offer.pickupEtaSec));
}

export function ticketTitle(ticket: ManagerOrderTicket): string {
  return ticket.subject ?? TICKET_TOPIC_LABELS[ticket.topic];
}

export function ticketCaption(ticket: ManagerOrderTicket, nowMs: number, hasTime: boolean): string {
  let state: string | null = null;

  if (ticket.status === SUPPORT_TICKET_STATUS.CLOSED) {
    state = TICKET_TEXTS.CLOSED;
  } else if (ticket.awaitingStaff) {
    const waitText = formatElapsedFromMs(
      elapsedMsBetween(ticket.lastMessageAt, nowMs),
    )?.compactLowercase;
    state = waitText === undefined ? null : TICKET_TEXTS.waiting(waitText);
  }

  return [ACTOR_LABELS[ticket.author], hasTime ? formatTime(ticket.lastMessageAt) : null, state]
    .filter((part) => part !== null)
    .join(TICKET_TEXTS.SEPARATOR);
}
