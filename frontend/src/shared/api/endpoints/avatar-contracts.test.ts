import { expect, test } from '@playwright/test';
import { clientOrderCourierSchema } from './client-order-courier';
import { currentCourierOrderSchema } from './courier-order';

const POINT = {
  city: 'Минск',
  street: 'ул. Ленина',
  house: '1',
  apartment: null,
  latitude: 53.9,
  longitude: 27.56,
};

test('should parse client order courier avatarUrl as string, null or omitted', () => {
  const base = {
    courier: {
      name: 'Дмитрий С.',
      vehicle: null,
      ratingAverage: null,
      ratingCount: 0,
    },
    deliveryCode: null,
  };

  expect(
    clientOrderCourierSchema.parse({
      ...base,
      courier: { ...base.courier, avatarUrl: '/api/orders/10/courier/avatar?v=123' },
    }).courier?.avatarUrl,
  ).toBe('/api/orders/10/courier/avatar?v=123');
  expect(
    clientOrderCourierSchema.parse({
      ...base,
      courier: { ...base.courier, avatarUrl: null },
    }).courier?.avatarUrl,
  ).toBeNull();
  expect(clientOrderCourierSchema.parse(base).courier?.avatarUrl).toBeNull();
});

test('should parse current courier order sender avatarUrl as string, null or omitted', () => {
  const baseOrder = {
    orderId: 10,
    status: 'courier_assigned',
    pickup: POINT,
    delivery: POINT,
    sender: { name: 'Иван Петров', phone: '+375291234567' },
    recipient: { name: 'Анна', phone: '+375291112233' },
    parcel: { weightKg: 1, lengthCm: 10, widthCm: 10, heightCm: 10, isFragile: false },
    distanceKm: 3.1,
    supportTicket: null,
  };

  expect(
    currentCourierOrderSchema.parse({
      order: {
        ...baseOrder,
        sender: { ...baseOrder.sender, avatarUrl: '/api/couriers/me/orders/10/sender/avatar?v=5' },
      },
    }).order?.sender.avatarUrl,
  ).toBe('/api/couriers/me/orders/10/sender/avatar?v=5');
  expect(
    currentCourierOrderSchema.parse({
      order: { ...baseOrder, sender: { ...baseOrder.sender, avatarUrl: null } },
    }).order?.sender.avatarUrl,
  ).toBeNull();
  expect(currentCourierOrderSchema.parse({ order: baseOrder }).order?.sender.avatarUrl).toBeNull();
});
