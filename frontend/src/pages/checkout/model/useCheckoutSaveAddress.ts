import { useState } from 'react';
import { useSavedAddresses, useSavedAddressesStore } from '@/entities/saved-address';
import { ROUTE_POINT, type RoutePointKind } from '@/shared/config';
import { ROLE, useAuthStore } from '@/shared/session';
import type { CheckoutFormValues } from './checkout-form';
import {
  canOfferSavePoint,
  type CheckoutPointSnapshot,
  persistCheckedCheckoutAddresses,
} from './checkout-save-addresses';

type RoutePointsMap = Record<RoutePointKind, Omit<CheckoutPointSnapshot, 'apartment'>>;

function buildEntries(
  points: RoutePointsMap,
  saveAddress: Record<RoutePointKind, boolean>,
  values: CheckoutFormValues,
) {
  return [
    {
      kind: ROUTE_POINT.PICKUP,
      checked: saveAddress[ROUTE_POINT.PICKUP],
      snapshot: { ...points[ROUTE_POINT.PICKUP], apartment: values.pickupApartment },
    },
    {
      kind: ROUTE_POINT.DELIVERY,
      checked: saveAddress[ROUTE_POINT.DELIVERY],
      snapshot: { ...points[ROUTE_POINT.DELIVERY], apartment: values.deliveryApartment },
    },
  ];
}

export function useCheckoutSaveAddress(
  points: RoutePointsMap,
  apartments: Record<RoutePointKind, string>,
) {
  const [saveAddress, setSaveAddress] = useState<Record<RoutePointKind, boolean>>({
    [ROUTE_POINT.PICKUP]: false,
    [ROUTE_POINT.DELIVERY]: false,
  });
  const isClient = useAuthStore((state) => state.user?.role === ROLE.CLIENT);
  const { items: savedItems } = useSavedAddresses();

  function persistChecked(values: CheckoutFormValues): Promise<void> {
    const store = useSavedAddressesStore.getState();

    return persistCheckedCheckoutAddresses({
      isClient,
      entries: buildEntries(points, saveAddress, values),
      getExistingItems: () => useSavedAddressesStore.getState().items,
      ensureLoaded: store.ensureLoaded,
      createItem: store.createItem,
      reloadCache: store.reload,
      resetSavedFlags: () =>
        setSaveAddress({ [ROUTE_POINT.PICKUP]: false, [ROUTE_POINT.DELIVERY]: false }),
    });
  }

  return {
    saveAddress,
    canSaveAddress: {
      [ROUTE_POINT.PICKUP]: canOfferSavePoint(isClient, savedItems, {
        ...points[ROUTE_POINT.PICKUP],
        apartment: apartments[ROUTE_POINT.PICKUP],
      }),
      [ROUTE_POINT.DELIVERY]: canOfferSavePoint(isClient, savedItems, {
        ...points[ROUTE_POINT.DELIVERY],
        apartment: apartments[ROUTE_POINT.DELIVERY],
      }),
    },
    toggleSaveAddress: (kind: RoutePointKind, checked: boolean) =>
      setSaveAddress((current) => ({ ...current, [kind]: checked })),
    clearSaveFlag: (kind: RoutePointKind) =>
      setSaveAddress((current) => (current[kind] ? { ...current, [kind]: false } : current)),
    persistChecked,
  };
}
