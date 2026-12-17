import type { Page } from '@playwright/test';
import {
  ORDER_STATUS,
  ORDERS_API_PATHS,
  type OrderDetails,
  type OrderStatus,
} from '../../src/shared/api/endpoints/order';
import { VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { TEST_ADDRESSES } from './mapbox';

const CITY = 'Минск';
const { SVERDLOVA, PRITYTSKOGO } = TEST_ADDRESSES;
const MINUTE = 60_000;

const DELIVERY_PATH: readonly OrderStatus[] = [
  ORDER_STATUS.PENDING,
  ORDER_STATUS.AWAITING_CONFIRMATION,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.COURIER_ASSIGNED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
  ORDER_STATUS.DELIVERED,
];

function buildTestHistory(status: OrderStatus, createdAt: Date): OrderDetails['history'] {
  if (status === ORDER_STATUS.AWAITING_CONFIRMATION) {
    return [
      { status: ORDER_STATUS.PENDING, changedAt: createdAt },
      {
        status: ORDER_STATUS.AWAITING_CONFIRMATION,
        changedAt: new Date(createdAt.getTime() + MINUTE),
      },
    ];
  }

  const reached = DELIVERY_PATH.indexOf(status);
  const path =
    reached === -1
      ? [ORDER_STATUS.PENDING, ORDER_STATUS.AWAITING_CONFIRMATION, status]
      : DELIVERY_PATH.slice(0, reached + 1);

  return path.map((pathStatus, index) => ({
    status: pathStatus,
    changedAt: new Date(createdAt.getTime() + index * MINUTE),
  }));
}

export function buildTestOrderDetails(
  orderId: number,
  status: OrderStatus = ORDER_STATUS.COURIER_ASSIGNED,
  now: Date = new Date(),
): OrderDetails {
  const isUnpaid = status === ORDER_STATUS.PENDING;
  const paidAt = isUnpaid ? null : new Date(now.getTime() + MINUTE);
  const confirmedAt =
    isUnpaid || status === ORDER_STATUS.AWAITING_CONFIRMATION
      ? null
      : new Date(now.getTime() + 2 * MINUTE);

  return {
    orderId,
    status,
    price: 9.23,
    currency: 'BYN',
    priceCoefficient: 1,
    distanceKm: 7.98,
    estimatedMinutes: null,
    estimatedDeliveryAt: null,
    createdAt: now,
    paidAt,
    confirmedAt,
    serverNow: now,
    confirmationExpiresAt: null,
    autoSearchEndsAt: null,
    assignmentExpiresAt: null,
    recipient: { name: 'Ольга Петрова', phone: '+375291234567' },
    parcel: { weightKg: 2.5, lengthCm: 40, widthCm: 30, heightCm: 20, isFragile: false },
    pickup: { ...SVERDLOVA, city: CITY, apartment: null },
    delivery: { ...PRITYTSKOGO, city: CITY, apartment: '4' },
    history: buildTestHistory(status, now),
    cancelledBy: null,
    cancelReason: null,
    rejectionReason: null,
    payment: null,
    supportTicket: null,
    review: null,
  };
}

export const COURIER_NAME = 'Дмитрий С.';
// Four digits the page shows as "Код 4 8 2 7".
export const DELIVERY_CODE = '4827';
export const COURIER_PHONE = '+375295551234';

const COURIER_VISIBLE_STATUSES: readonly OrderStatus[] = [
  ORDER_STATUS.COURIER_ASSIGNED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
  ORDER_STATUS.DELIVERED,
];
const CONTACT_STATUSES: readonly OrderStatus[] = [
  ORDER_STATUS.COURIER_ASSIGNED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
];
const CODE_VISIBLE_STATUSES: readonly OrderStatus[] = [
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
];

// The answer of GET /api/orders/:orderId/courier for an order at this status: the courier from
// the assignment on, the code only while the parcel is on its way.
export function buildTestOrderCourier(status: OrderStatus) {
  return {
    courier: COURIER_VISIBLE_STATUSES.includes(status)
      ? {
          name: COURIER_NAME,
          vehicle: {
            type: VEHICLE_TYPE.CAR,
            brand: 'Skoda',
            model: 'Octavia',
            licensePlate: '1234 AB-7',
          },
          ratingAverage: null,
          ratingCount: 0,
          ...(CONTACT_STATUSES.includes(status) ? { phone: COURIER_PHONE } : {}),
        }
      : null,
    deliveryCode: CODE_VISIBLE_STATUSES.includes(status) ? DELIVERY_CODE : null,
  };
}

// The courier and the code of the order at the status `getStatus` gives at the moment of the request.
export async function stubOrderCourier(
  page: Page,
  orderId: number,
  getStatus: () => OrderStatus,
): Promise<void> {
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${orderId}/courier`, (route) =>
    route.fulfill({ json: buildTestOrderCourier(getStatus()) }),
  );
}

// The backend answers that the signed-in client has this order, and who carries it.
export async function stubOrderDetails(
  page: Page,
  orderId: number,
  status: OrderStatus = ORDER_STATUS.COURIER_ASSIGNED,
): Promise<void> {
  await page.route(`**${API_BASE_PATH}${ORDERS_API_PATHS.ORDERS}/${orderId}`, (route) =>
    route.fulfill({ json: buildTestOrderDetails(orderId, status) }),
  );
  await stubOrderCourier(page, orderId, () => status);
}
