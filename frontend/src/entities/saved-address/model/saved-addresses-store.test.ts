import { expect, test } from '@playwright/test';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import type { SavedAddress } from '../api/saved-address-schemas';
import { resetSavedAddressesStore, useSavedAddressesStore } from './saved-addresses-store';

function makeClientUser(userId: number) {
  return {
    userId,
    firstName: 'Анна',
    lastName: 'Тестова',
    email: `client-${userId}@example.com`,
    phone: '+375291234567',
    role: ROLE.CLIENT,
    emailVerified: true,
    avatarUrl: null,
  };
}

function makeAddress(overrides: Partial<SavedAddress> = {}): SavedAddress {
  return {
    addressId: 1,
    label: 'Дом',
    city: 'Минск',
    street: 'улица Свердлова',
    house: '13а',
    apartment: '12',
    latitude: 53.8945,
    longitude: 27.5486,
    isDefault: false,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  };
}

test.beforeEach(() => {
  resetSavedAddressesStore();
  useAuthStore.setState({
    user: makeClientUser(1),
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: 1,
    verificationCooldownUntilMs: null,
  });
});

test('should recover cleanly from load failure on retry and refuse loading for non-client roles', async () => {
  await useSavedAddressesStore.getState().loadWith(() => Promise.reject(new Error('Network fail')));
  expect(useSavedAddressesStore.getState().status).toBe('error');
  expect(useSavedAddressesStore.getState().items).toEqual([]);

  await useSavedAddressesStore.getState().loadWith(() => Promise.resolve([makeAddress()]));
  expect(useSavedAddressesStore.getState().status).toBe('ready');
  expect(useSavedAddressesStore.getState().items).toHaveLength(1);

  useAuthStore.setState((state) => ({
    user: { ...makeClientUser(2), role: ROLE.COURIER },
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: state.sessionEpoch + 1,
  }));
  await useSavedAddressesStore
    .getState()
    .loadWith(() => Promise.resolve([makeAddress({ addressId: 9 })]));
  expect(useSavedAddressesStore.getState().items).toEqual([]);
  expect(useSavedAddressesStore.getState().status).toBe('idle');
});

test('should ignore stale load response when session expires or user changes', async () => {
  let resolveFetch: (items: SavedAddress[]) => void = () => {};
  const listPromise = useSavedAddressesStore.getState().loadWith(
    () =>
      new Promise<SavedAddress[]>((resolve) => {
        resolveFetch = resolve;
      }),
  );

  useAuthStore.setState((state) => ({
    user: makeClientUser(2),
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: state.sessionEpoch + 1,
  }));

  resolveFetch([makeAddress({ addressId: 99, label: 'Чужой адрес' })]);
  await listPromise;

  const current = useSavedAddressesStore.getState();
  expect(current.items).toEqual([]);
  expect(current.status).toBe('idle');
});

test('should ignore stale response after logout and re-login to same account', async () => {
  let resolveFetch: (items: SavedAddress[]) => void = () => {};
  const loadPromise = useSavedAddressesStore.getState().loadWith(
    () =>
      new Promise<SavedAddress[]>((resolve) => {
        resolveFetch = resolve;
      }),
  );

  useAuthStore.setState((state) => ({
    user: null,
    status: AUTH_STATUS.GUEST,
    sessionEpoch: state.sessionEpoch + 1,
  }));
  useAuthStore.setState((state) => ({
    user: makeClientUser(1),
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: state.sessionEpoch + 1,
  }));

  resolveFetch([makeAddress({ addressId: 77, label: 'Устаревший' })]);
  await loadPromise;

  expect(useSavedAddressesStore.getState().items).toEqual([]);
});
