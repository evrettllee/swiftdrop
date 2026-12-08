import { expect, test } from '@playwright/test';
import { VEHICLE_TYPE, type CourierMe } from '@/shared/api';
import {
  type AutoOfflineStorage,
  getUnshownAutoOfflineAt,
  markAutoOfflineNoticeShown,
  resetAutoOfflineNoticeMemory,
} from './auto-offline-notice';

const BASE_PROFILE: CourierMe = {
  isAvailable: false,
  vehicle: {
    type: VEHICLE_TYPE.CAR,
    brand: 'Skoda',
    model: 'Octavia',
    licensePlate: '1234 AB-7',
  },
  activeOrderId: null,
  ratingAverage: null,
  ratingCount: 0,
  autoOfflineAt: null,
};

function createMemoryStorage(): AutoOfflineStorage {
  const data = new Map<string, string>();

  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

test('should trigger auto-offline notice once per incident per courier user', () => {
  resetAutoOfflineNoticeMemory();
  const storage = createMemoryStorage();
  const incidentA = '2026-12-06T12:10:00.000Z';
  const incidentB = '2026-12-06T12:30:00.000Z';

  expect(getUnshownAutoOfflineAt(1, { ...BASE_PROFILE, autoOfflineAt: incidentA }, storage)).toBe(
    incidentA,
  );
  markAutoOfflineNoticeShown(1, incidentA, storage);

  expect(
    getUnshownAutoOfflineAt(1, { ...BASE_PROFILE, autoOfflineAt: incidentA }, storage),
  ).toBeNull();
  expect(getUnshownAutoOfflineAt(2, { ...BASE_PROFILE, autoOfflineAt: incidentA }, storage)).toBe(
    incidentA,
  );
  expect(getUnshownAutoOfflineAt(1, { ...BASE_PROFILE, autoOfflineAt: incidentB }, storage)).toBe(
    incidentB,
  );
});

test('should ignore manual offline, online shifts, and active orders', () => {
  resetAutoOfflineNoticeMemory();
  const storage = createMemoryStorage();
  const incident = '2026-12-06T12:10:00.000Z';

  expect(getUnshownAutoOfflineAt(1, BASE_PROFILE, storage)).toBeNull();
  expect(
    getUnshownAutoOfflineAt(
      1,
      { ...BASE_PROFILE, isAvailable: true, autoOfflineAt: incident },
      storage,
    ),
  ).toBeNull();
  expect(
    getUnshownAutoOfflineAt(
      1,
      { ...BASE_PROFILE, activeOrderId: 77, autoOfflineAt: incident },
      storage,
    ),
  ).toBeNull();
});
