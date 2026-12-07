import { expect, test } from '@playwright/test';
import {
  getCourierPosition,
  getCourierProfile,
  setCourierPosition,
  setCourierProfile,
} from '@/entities/courier';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import { bindCourierSessionCleanup } from './courier-session';

function makeCourier(userId: number) {
  return {
    userId,
    firstName: 'Иван',
    lastName: 'Курьер',
    email: `c${userId}@example.com`,
    phone: null,
    role: ROLE.COURIER,
    emailVerified: true,
    avatarUrl: null,
  };
}

test('should clear courier position and profile on logout, expiry, and user replacement', () => {
  useAuthStore.setState({ user: makeCourier(1), status: AUTH_STATUS.AUTHENTICATED });
  const stop = bindCourierSessionCleanup();

  setCourierPosition({ latitude: 53.9, longitude: 27.56 });
  setCourierProfile({
    isAvailable: true,
    vehicle: { type: 'car', brand: null, model: null, licensePlate: null },
    activeOrderId: null,
    ratingAverage: null,
    ratingCount: 0,
    autoOfflineAt: null,
  });

  useAuthStore.setState({ user: makeCourier(1), status: AUTH_STATUS.AUTHENTICATED });
  expect(getCourierPosition()).toEqual({ latitude: 53.9, longitude: 27.56 });

  useAuthStore.setState({ user: makeCourier(2), status: AUTH_STATUS.AUTHENTICATED });
  expect(getCourierPosition()).toBeNull();
  expect(getCourierProfile()).toBeNull();

  setCourierPosition({ latitude: 53.91, longitude: 27.57 });
  useAuthStore.setState({ user: null, status: AUTH_STATUS.GUEST });
  expect(getCourierPosition()).toBeNull();

  stop();
  useAuthStore.setState({ user: null, status: AUTH_STATUS.GUEST });
});
