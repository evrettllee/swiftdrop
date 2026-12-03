import type { Route } from '@playwright/test';
import { z } from 'zod';
import {
  createSavedAddressSchema,
  SAVED_ADDRESSES_MAX_COUNT,
  type SavedAddress,
  updateSavedAddressSchema,
} from '../../../src/entities/saved-address';
import { HTTP_METHOD, HTTP_STATUS } from '../../../src/shared/api/request-config';

export type SavedAddressesApiStub = {
  items: SavedAddress[];
  createCalls: number;
  patchPayloads: Array<z.output<typeof updateSavedAddressSchema>>;
  deleteCalls: number;
  setGetErrorOnce: (status?: number) => void;
  setDeleteErrorOnce: (status?: number) => void;
  setNextCreateConflict: () => void;
};

export type StubFlags = {
  getError: number | null;
  deleteError: number | null;
  nextConflict: boolean;
};

export function sortStubAddresses(items: readonly SavedAddress[]): SavedAddress[] {
  return [...items].sort((left, right) => {
    if (left.isDefault !== right.isDefault) {
      return left.isDefault ? -1 : 1;
    }
    const diff = Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
    return diff !== 0 ? diff : right.addressId - left.addressId;
  });
}

export async function handleSavedAddressesRootRoute(
  route: Route,
  state: SavedAddressesApiStub,
  flags: StubFlags,
  nextIdRef: { current: number },
): Promise<void> {
  if (route.request().method() === HTTP_METHOD.GET) {
    if (flags.getError !== null) {
      const status = flags.getError;
      flags.getError = null;
      await route.fulfill({ status, json: { message: 'Ошибка загрузки адресов' } });
      return;
    }
    await route.fulfill({ json: sortStubAddresses(state.items) });
    return;
  }
  if (route.request().method() !== HTTP_METHOD.POST) {
    await route.fallback();
    return;
  }
  state.createCalls += 1;
  if (flags.nextConflict || state.items.length >= SAVED_ADDRESSES_MAX_COUNT) {
    flags.nextConflict = false;
    await route.fulfill({
      status: HTTP_STATUS.CONFLICT,
      json: { message: `Можно сохранить не более ${SAVED_ADDRESSES_MAX_COUNT} адресов` },
    });
    return;
  }
  const body = createSavedAddressSchema.parse(route.request().postDataJSON());
  const isDefault = body.isDefault === true;
  if (isDefault) state.items = state.items.map((item) => ({ ...item, isDefault: false }));
  const now = new Date().toISOString();
  const created: SavedAddress = {
    addressId: nextIdRef.current++,
    label: body.label ?? null,
    city: body.city,
    street: body.street,
    house: body.house,
    apartment: body.apartment ?? null,
    latitude: body.latitude,
    longitude: body.longitude,
    isDefault,
    createdAt: now,
    updatedAt: now,
  };
  state.items = sortStubAddresses([...state.items, created]);
  await route.fulfill({ status: 201, json: created });
}

export async function handleSavedAddressItemRoute(
  route: Route,
  state: SavedAddressesApiStub,
  flags: StubFlags,
): Promise<void> {
  const addressId = Number(new URL(route.request().url()).pathname.split('/').pop());
  if (route.request().method() === HTTP_METHOD.PATCH) {
    const body = updateSavedAddressSchema.parse(route.request().postDataJSON());
    state.patchPayloads.push(body);
    const target = state.items.find((item) => item.addressId === addressId);
    if (target === undefined) {
      await route.fulfill({ status: HTTP_STATUS.NOT_FOUND, json: { message: 'Адрес не найден' } });
      return;
    }
    const nextDefault = body.isDefault ?? target.isDefault;
    if (nextDefault) state.items = state.items.map((item) => ({ ...item, isDefault: false }));
    const updated: SavedAddress = {
      ...target,
      label: body.label === undefined ? target.label : body.label,
      apartment: body.apartment === undefined ? target.apartment : body.apartment,
      city: body.city ?? target.city,
      street: body.street ?? target.street,
      house: body.house ?? target.house,
      latitude: body.latitude ?? target.latitude,
      longitude: body.longitude ?? target.longitude,
      isDefault: nextDefault,
      updatedAt: new Date().toISOString(),
    };
    state.items = sortStubAddresses(
      state.items.map((item) => (item.addressId === addressId ? updated : item)),
    );
    await route.fulfill({ json: updated });
    return;
  }
  if (route.request().method() !== HTTP_METHOD.DELETE) {
    await route.fallback();
    return;
  }
  state.deleteCalls += 1;
  if (flags.deleteError !== null) {
    const status = flags.deleteError;
    flags.deleteError = null;
    await route.fulfill({ status, json: { message: 'Не удалось удалить адрес' } });
    return;
  }
  state.items = state.items.filter((item) => item.addressId !== addressId);
  await route.fulfill({ status: HTTP_STATUS.NO_CONTENT });
}
