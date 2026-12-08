import { expect, test } from '@playwright/test';
import type { SavedAddress } from '@/entities/saved-address';
import {
  buildInitialAddressForm,
  buildSavedAddressCreateInput,
  buildSavedAddressUpdateInput,
  validateAddressForm,
} from './address-form';
import {
  isAddressLabelPreset,
  resolveInitialLabelMode,
  resolveNextLabelState,
} from './address-label';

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

test('should require geocoded suggestion with city, street, house, and valid coordinates', () => {
  const emptyForm = buildInitialAddressForm(null);
  expect(emptyForm.isDefault).toBe(false);
  expect(validateAddressForm(emptyForm).addressText).toBeDefined();

  const typedOnly = { ...emptyForm, addressText: 'улица Свердлова 13а' };
  expect(validateAddressForm(typedOnly).addressText).toBeDefined();

  const incomplete = {
    ...typedOnly,
    point: { latitude: 53.8945, longitude: 27.5486 },
    parts: { city: 'Минск', street: 'улица Свердлова', house: null },
  };
  expect(validateAddressForm(incomplete).addressText).toBeDefined();

  const valid = {
    ...typedOnly,
    label: 'Работа',
    apartment: '402',
    isDefault: true,
    point: { latitude: 53.8945, longitude: 27.5486 },
    parts: { city: 'Минск', street: 'улица Свердлова', house: '13а' },
  };
  expect(validateAddressForm(valid)).toEqual({});
  expect(buildSavedAddressCreateInput(valid)).toEqual({
    label: 'Работа',
    city: 'Минск',
    street: 'улица Свердлова',
    house: '13а',
    apartment: '402',
    latitude: 53.8945,
    longitude: 27.5486,
    isDefault: true,
  });
});

test('should clear optional label and apartment to null when editing an existing address', () => {
  const original = makeSavedAddress();
  const editInitial = buildInitialAddressForm(original);
  expect(buildSavedAddressUpdateInput(original, editInitial)).toBeNull();

  const patch = buildSavedAddressUpdateInput(original, {
    ...editInitial,
    label: '   ',
    apartment: '',
    isDefault: true,
  });
  expect(patch).toEqual({ label: null, apartment: null, isDefault: true });
});

test('should resolve preset and custom label modes and preserve custom labels on edit', () => {
  expect(isAddressLabelPreset('Дом')).toBe(true);
  expect(isAddressLabelPreset('Склад')).toBe(false);
  expect(resolveInitialLabelMode(null)).toBe('none');
  expect(resolveInitialLabelMode('Учёба')).toBe('Учёба');
  expect(resolveInitialLabelMode('Дача')).toBe('other');

  const customAddress = makeSavedAddress({ label: 'Дача' });
  const customInitial = buildInitialAddressForm(customAddress);
  expect(customInitial.label).toBe('Дача');
  expect(resolveInitialLabelMode(customInitial.label)).toBe('other');

  expect(resolveNextLabelState('none', 'Дом', '')).toEqual({ mode: 'Дом', value: 'Дом' });
  expect(resolveNextLabelState('Дом', 'Дом', 'Дом')).toEqual({ mode: 'none', value: '' });
  expect(resolveNextLabelState('Дом', 'other', 'Дом')).toEqual({ mode: 'other', value: '' });
  expect(resolveNextLabelState('none', 'other', 'Моя студия')).toEqual({
    mode: 'other',
    value: 'Моя студия',
  });
});
