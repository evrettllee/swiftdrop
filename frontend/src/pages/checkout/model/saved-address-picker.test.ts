import { expect, test } from '@playwright/test';
import {
  type SavedAddress,
  sortSavedAddresses,
  toSavedAddressSuggestion,
} from '@/entities/saved-address';
import { CHECKBOX_UNCHECKED_VALUE, ROUTE_POINT } from '@/shared/config';
import { CHECKOUT_FIELD } from '../config/checkout-form';
import { buildCheckoutDraft } from '../lib/checkout-draft';
import { buildOrderInput } from '../lib/order-input';
import { applySavedAddressToPoint, isSavedAddressSelectedForPoint } from './saved-address-picker';

function makeSavedAddress(overrides: Partial<SavedAddress> = {}): SavedAddress {
  return {
    addressId: 5,
    label: 'Дом',
    city: 'Минск',
    street: 'улица Свердлова',
    house: '13а',
    apartment: '12',
    latitude: 53.8945,
    longitude: 27.5486,
    isDefault: true,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  };
}

test('should map saved address into suggestion and apartment independently for pickup and delivery', () => {
  const pickupCalls: Array<{ suggestionName: string; apartment: string }> = [];
  const deliveryCalls: Array<{ suggestionName: string; apartment: string }> = [];
  const pickupAddr = makeSavedAddress();
  const deliveryAddr = makeSavedAddress({
    addressId: 6,
    label: 'Склад',
    street: 'улица Тимирязева',
    house: '65а',
    apartment: null,
    latitude: 53.921,
    longitude: 27.512,
    isDefault: false,
  });

  applySavedAddressToPoint({
    kind: ROUTE_POINT.PICKUP,
    address: pickupAddr,
    selectSuggestion: (_kind, suggestion) =>
      pickupCalls.push({ suggestionName: suggestion.name, apartment: '' }),
    setApartmentValue: (kind, apartment) => {
      if (kind === ROUTE_POINT.PICKUP && pickupCalls.length > 0) {
        pickupCalls[pickupCalls.length - 1].apartment = apartment;
      }
    },
  });

  applySavedAddressToPoint({
    kind: ROUTE_POINT.DELIVERY,
    address: deliveryAddr,
    selectSuggestion: (_kind, suggestion) =>
      deliveryCalls.push({ suggestionName: suggestion.name, apartment: '' }),
    setApartmentValue: (kind, apartment) => {
      if (kind === ROUTE_POINT.DELIVERY && deliveryCalls.length > 0) {
        deliveryCalls[deliveryCalls.length - 1].apartment = apartment;
      }
    },
  });

  expect(pickupCalls).toEqual([{ suggestionName: 'улица Свердлова 13а', apartment: '12' }]);
  expect(deliveryCalls).toEqual([{ suggestionName: 'улица Тимирязева 65а', apartment: '' }]);
});

test('should prioritize default address and detect active selection until manually edited', () => {
  const regular = makeSavedAddress({ addressId: 1, isDefault: false, label: 'Офис' });
  const def = makeSavedAddress({ addressId: 2, isDefault: true, label: 'Дом' });
  const prioritized = sortSavedAddresses([regular, def]);

  expect(prioritized[0].addressId).toBe(2);

  const suggestion = toSavedAddressSuggestion(def);
  expect(isSavedAddressSelectedForPoint(def, suggestion.point, suggestion.parts, '12')).toBe(true);
  expect(isSavedAddressSelectedForPoint(def, null, null, '12')).toBe(false);
  expect(isSavedAddressSelectedForPoint(def, suggestion.point, suggestion.parts, '99')).toBe(false);
});

test('should produce complete order input without saved addressId and keep checkout draft valid', () => {
  const pickupSaved = makeSavedAddress();
  const deliverySaved = makeSavedAddress({
    addressId: 9,
    street: 'проспект Притыцкого',
    house: '83',
    apartment: null,
    latitude: 53.9066,
    longitude: 27.4565,
    isDefault: false,
  });
  const pickupSuggestion = toSavedAddressSuggestion(pickupSaved);
  const deliverySuggestion = toSavedAddressSuggestion(deliverySaved);

  const values = {
    [CHECKOUT_FIELD.RECIPIENT_NAME]: 'Ирина Козлова',
    [CHECKOUT_FIELD.RECIPIENT_PHONE]: '+375291234567',
    [CHECKOUT_FIELD.PICKUP_APARTMENT]: '12',
    [CHECKOUT_FIELD.DELIVERY_APARTMENT]: '',
  };

  const orderInput = buildOrderInput(
    { point: pickupSuggestion.point, parts: pickupSuggestion.parts },
    { point: deliverySuggestion.point, parts: deliverySuggestion.parts },
    { weightKg: 2, lengthCm: 30, widthCm: 20, heightCm: 10, isFragile: false },
    values,
  );

  expect(orderInput).not.toBeNull();
  expect(orderInput?.pickup).toEqual({
    latitude: 53.8945,
    longitude: 27.5486,
    city: 'Минск',
    street: 'улица Свердлова',
    house: '13а',
    apartment: '12',
  });
  expect(orderInput?.delivery).toEqual({
    latitude: 53.9066,
    longitude: 27.4565,
    city: 'Минск',
    street: 'проспект Притыцкого',
    house: '83',
  });
  expect('addressId' in (orderInput?.pickup ?? {})).toBe(false);
  expect('addressId' in (orderInput?.delivery ?? {})).toBe(false);

  const draft = buildCheckoutDraft(
    {
      [ROUTE_POINT.PICKUP]: {
        point: pickupSuggestion.point,
        text: pickupSuggestion.name,
        parts: pickupSuggestion.parts,
      },
      [ROUTE_POINT.DELIVERY]: {
        point: deliverySuggestion.point,
        text: deliverySuggestion.name,
        parts: deliverySuggestion.parts,
      },
    },
    {
      weightKg: '2',
      lengthCm: '30',
      widthCm: '20',
      heightCm: '10',
      isFragile: CHECKBOX_UNCHECKED_VALUE,
    },
    values,
  );
  expect(draft.apartments?.[ROUTE_POINT.PICKUP]).toBe('12');
  expect(draft.apartments?.[ROUTE_POINT.DELIVERY]).toBe('');
});
