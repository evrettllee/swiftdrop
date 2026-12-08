import { formatOrderNumber, getOrderStatusMeta, STATUS_AUDIENCE } from '@/entities/order';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/shared/config';
import { formatElapsedFromMs } from '@/shared/lib/format';
import { COURIER_MAP_STATE, type CourierMapState } from '@/shared/staff-api';
import { PIN_TONE, type PinTone } from '@/shared/ui/route-map';
import { MANAGER_MAP_TEXTS as TEXTS } from '../config/texts';
import { CARD_TEXTS, DURATION_TEXTS, STATE_TEXTS } from '../config/texts';
import type { LiveCourier } from './courier-state';

const SECONDS_PER_MINUTE = 60;

const STATE_LABELS: Record<CourierMapState, string> = {
  [COURIER_MAP_STATE.FREE]: STATE_TEXTS.FREE,
  [COURIER_MAP_STATE.ON_ORDER]: STATE_TEXTS.ON_ORDER,
  [COURIER_MAP_STATE.OFFER]: STATE_TEXTS.OFFER,
  [COURIER_MAP_STATE.NO_SIGNAL]: STATE_TEXTS.NO_SIGNAL,
};

const PIN_TONES: Record<CourierMapState, PinTone> = {
  [COURIER_MAP_STATE.FREE]: PIN_TONE.FILLED,
  [COURIER_MAP_STATE.OFFER]: PIN_TONE.FILLED,
  [COURIER_MAP_STATE.ON_ORDER]: PIN_TONE.RING,
  [COURIER_MAP_STATE.NO_SIGNAL]: PIN_TONE.MUTED,
};

export function elapsedPositionMs(seenAt: number | null | undefined, now: number): number | null {
  if (
    seenAt === null ||
    seenAt === undefined ||
    !Number.isFinite(seenAt) ||
    !Number.isFinite(now)
  ) {
    return null;
  }

  return Math.max(0, now - seenAt);
}

export function durationText(ms: number): string {
  const safeMs = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const seconds = Math.floor(safeMs / MS_PER_SECOND);
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);

  if (minutes === 0) {
    return DURATION_TEXTS.seconds(seconds);
  }

  return formatElapsedFromMs(safeMs)?.compact ?? DURATION_TEXTS.seconds(seconds);
}

export function stateLabel(state: CourierMapState): string {
  return STATE_LABELS[state];
}

export function stateText(courier: LiveCourier, now: number): string {
  const elapsedMs = elapsedPositionMs(courier.seenAt, now);

  if (courier.state === COURIER_MAP_STATE.NO_SIGNAL && elapsedMs !== null) {
    return STATE_TEXTS.noSignalFor(durationText(elapsedMs));
  }

  return STATE_LABELS[courier.state];
}

export function pinTone(state: CourierMapState): PinTone {
  return PIN_TONES[state];
}

export function positionAgo(courier: LiveCourier, now: number): string | null {
  const elapsedMs = elapsedPositionMs(courier.seenAt, now);

  return elapsedMs === null ? null : CARD_TEXTS.ago(durationText(elapsedMs));
}

export type CourierOrderLink = { orderId: number; text: string };

export function orderLinkOf(courier: LiveCourier): CourierOrderLink | null {
  if (courier.activeOrder !== null) {
    const { orderId, status } = courier.activeOrder;
    const label = getOrderStatusMeta(status, STATUS_AUDIENCE.STAFF).label.toLowerCase();

    return { orderId, text: CARD_TEXTS.activeOrder(formatOrderNumber(orderId), label) };
  }

  if (courier.openOfferOrderId !== null) {
    const orderId = courier.openOfferOrderId;

    return { orderId, text: CARD_TEXTS.offerOrder(formatOrderNumber(orderId)) };
  }

  return null;
}

export function etaMinutes(estimatedDeliveryAt: Date, now: number): number {
  return Math.max(Math.ceil((estimatedDeliveryAt.getTime() - now) / MS_PER_MINUTE), 1);
}

export function courierEmptyText(
  search: string | null,
  hasStateFilter: boolean,
  hasVehicleFilter: boolean,
): string | null {
  if (search !== null) {
    return TEXTS.bySearch(search);
  }

  if (hasVehicleFilter) {
    return TEXTS.BY_FILTERS;
  }

  return hasStateFilter ? TEXTS.BY_FILTER : null;
}
