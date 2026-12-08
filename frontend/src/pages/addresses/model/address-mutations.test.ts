import { expect, test } from '@playwright/test';
import type { SavedAddress } from '@/entities/saved-address';
import { ApiError, HTTP_STATUS } from '@/shared/api';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import {
  type AddressDialogState,
  runDeleteAddress,
  runSaveAddress,
  runToggleDefaultAddress,
} from './address-mutations';

function makeSavedAddress(overrides: Partial<SavedAddress> = {}): SavedAddress {
  return {
    addressId: 10,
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

test('should prevent duplicate submissions and preserve state when save or delete fails', async () => {
  useAuthStore.setState({
    user: {
      userId: 1,
      firstName: 'Анна',
      lastName: 'Т',
      email: 'a@example.com',
      phone: null,
      role: ROLE.CLIENT,
      emailVerified: true,
      avatarUrl: null,
    },
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: 4,
    verificationCooldownUntilMs: null,
  });

  const isSavingRef = { current: false };
  let createCalls = 0;
  let resolveCreate: (v: SavedAddress) => void = () => {};
  let formError: string | null = null;
  let closed = false;
  const dialog: AddressDialogState = { kind: 'create' };
  const validValues = {
    label: 'Офис',
    addressText: 'улица Свердлова 13а',
    apartment: '',
    isDefault: false,
    point: { latitude: 53.8945, longitude: 27.5486 },
    parts: { city: 'Минск', street: 'улица Свердлова', house: '13а' },
  };

  const first = runSaveAddress({
    dialog,
    values: validValues,
    isSavingRef,
    setIsSaving: () => {},
    setFormError: (m) => {
      formError = m;
    },
    closeDialog: () => {
      closed = true;
    },
    createItem: () => {
      createCalls += 1;
      return new Promise<SavedAddress>((resolve) => {
        resolveCreate = resolve;
      });
    },
    updateItem: () => Promise.resolve(null),
  });
  await runSaveAddress({
    dialog,
    values: validValues,
    isSavingRef,
    setIsSaving: () => {},
    setFormError: () => {},
    closeDialog: () => {},
    createItem: () => {
      createCalls += 1;
      return Promise.resolve(null);
    },
    updateItem: () => Promise.resolve(null),
  });
  expect(createCalls).toBe(1);
  resolveCreate(makeSavedAddress());
  await first;
  expect(closed).toBe(true);
  expect(formError).toBeNull();

  let deleteError: string | null = null;
  let cleared = false;
  await runDeleteAddress({
    deleteTarget: makeSavedAddress(),
    isDeletingRef: { current: false },
    setIsDeleting: () => {},
    setDeleteError: (m) => {
      deleteError = m;
    },
    clearDeleteTarget: () => {
      cleared = true;
    },
    deleteItem: () => Promise.reject(new ApiError(HTTP_STATUS.CONFLICT, 'Conflict error')),
  });
  expect(cleared).toBe(false);
  expect(deleteError).toBe('Conflict error');

  let defaultError: string | null = null;
  await runToggleDefaultAddress({
    address: makeSavedAddress(),
    nextDefault: true,
    isDefaultBusyRef: { current: false },
    setBusyDefaultId: () => {},
    setActionError: (m) => {
      defaultError = m;
    },
    updateItem: () => Promise.reject(new Error('boom')),
  });
  expect(defaultError).toBeTruthy();
});
