import { expect, test } from '@playwright/test';
import { managerOrderDetailsSchema } from './manager-order';

const AT = '2026-12-01T10:00:00.000Z';
const POINT = {
  city: 'Минск',
  street: 'ул. Ленина',
  house: '1',
  apartment: null,
  latitude: 53.9,
  longitude: 27.56,
};

function payload(clientAvatarUrl?: string | null, courierAvatarUrl?: string | null) {
  return {
    id: 10,
    status: 'courier_assigned',
    createdAt: AT,
    paidAt: AT,
    confirmedAt: AT,
    statusChangedAt: AT,
    finishedAt: null,
    estimatedDeliveryAt: AT,
    client: {
      id: 2,
      name: 'Иван Петров',
      phone: '+375291234567',
      email: 'client@example.com',
      ...(clientAvatarUrl === undefined ? {} : { avatarUrl: clientAvatarUrl }),
    },
    courier: {
      id: 3,
      name: 'Дмитрий Соколов',
      phone: '+375331112233',
      vehicle: null,
      ratingAverage: null,
      ratingCount: 0,
      ...(courierAvatarUrl === undefined ? {} : { avatarUrl: courierAvatarUrl }),
    },
    recipient: { name: 'Анна', phone: '+375291112233' },
    route: { from: POINT, to: POINT },
    parcel: { weight: 1, length: 10, width: 10, height: 10, fragile: false },
    pricing: { price: 10, coefficient: 1, distanceKm: 3, estimatedMinutes: 15, tariffName: 'База' },
    payment: {
      state: 'paid',
      paidAt: AT,
      refundedAt: null,
      refundStatus: null,
      refundRequiresReview: false,
      refundFailureCode: null,
    },
    history: [],
    offers: [],
    tickets: [],
    actions: {
      canConfirm: false,
      canReject: false,
      canAssign: false,
      canReassign: true,
      canRestartAutoAssign: true,
      canCancel: true,
    },
    review: null,
    serverNow: AT,
    confirmationExpiresAt: null,
    autoSearchEndsAt: null,
    assignmentExpiresAt: null,
    actionsExpireAt: null,
    rejectionReason: null,
  };
}

test('should parse client and courier avatarUrl as string, null or omitted', () => {
  const withUrls = managerOrderDetailsSchema.parse(
    payload('/api/manager/orders/10/client/avatar?v=1', '/api/manager/couriers/3/avatar?v=2'),
  );
  expect(withUrls.client.avatarUrl).toBe('/api/manager/orders/10/client/avatar?v=1');
  expect(withUrls.courier?.avatarUrl).toBe('/api/manager/couriers/3/avatar?v=2');

  const withNulls = managerOrderDetailsSchema.parse(payload(null, null));
  expect(withNulls.client.avatarUrl).toBeNull();
  expect(withNulls.courier?.avatarUrl).toBeNull();

  const omitted = managerOrderDetailsSchema.parse(payload());
  expect(omitted.client.avatarUrl).toBeNull();
  expect(omitted.courier?.avatarUrl).toBeNull();
});
