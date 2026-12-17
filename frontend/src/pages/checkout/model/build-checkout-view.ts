import type { FormEvent } from 'react';
import type { useEstimate } from '@/features/estimate-price';
import type { usePackageForm } from '@/features/package-form';
import type { useRouteAddresses } from '@/features/route-picker';
import type { SavedAddress } from '@/entities/saved-address';
import { ROUTE_POINT, type RoutePointKind } from '@/shared/config';
import type { useForm } from '@/shared/lib/forms';
import { CHECKOUT_FIELD } from '../config/checkout-form';
import { CHECKOUT_TEXTS } from '../config/texts';
import { getAddressError } from '../lib/order-input';
import type { checkoutFormSchema } from './checkout-form';
import { applySavedAddressToPoint } from './saved-address-picker';
import type { useCheckoutSaveAddress } from './useCheckoutSaveAddress';
import type { usePlaceOrder } from './usePlaceOrder';

const APARTMENT_BY_KIND = {
  [ROUTE_POINT.PICKUP]: CHECKOUT_FIELD.PICKUP_APARTMENT,
  [ROUTE_POINT.DELIVERY]: CHECKOUT_FIELD.DELIVERY_APARTMENT,
} as const;

export type CheckoutPoints = ReturnType<typeof resolveCheckoutPoints>;

export function resolveCheckoutPoints(route: ReturnType<typeof useRouteAddresses>) {
  return {
    [ROUTE_POINT.PICKUP]: { point: route.pickup, parts: route.parts[ROUTE_POINT.PICKUP] },
    [ROUTE_POINT.DELIVERY]: { point: route.delivery, parts: route.parts[ROUTE_POINT.DELIVERY] },
  };
}

type BuildCheckoutViewParams = {
  route: ReturnType<typeof useRouteAddresses>;
  packageForm: ReturnType<typeof usePackageForm>;
  estimate: ReturnType<typeof useEstimate>;
  form: ReturnType<typeof useForm<typeof checkoutFormSchema>>;
  saveState: ReturnType<typeof useCheckoutSaveAddress>;
  placement: ReturnType<typeof usePlaceOrder>;
  points: CheckoutPoints;
  isAttempted: boolean;
  setIsAttempted: (attempted: boolean) => void;
  waitNotice: {
    estimateWaitError: string | null;
    clearEstimateWaitError: () => void;
  };
};

export function buildCheckoutView(params: BuildCheckoutViewParams) {
  const { route, packageForm, estimate, form, saveState, placement, points, isAttempted } = params;

  return {
    route: {
      ...route,
      changeText: (kind: RoutePointKind, text: string) => {
        saveState.clearSaveFlag(kind);
        route.changeText(kind, text);
      },
    },
    packageForm,
    estimate,
    form: { ...form, formError: form.formError ?? params.waitNotice.estimateWaitError },
    saveAddress: saveState.saveAddress,
    canSaveAddress: saveState.canSaveAddress,
    toggleSaveAddress: saveState.toggleSaveAddress,
    selectSavedAddress: (kind: RoutePointKind, address: SavedAddress) => {
      saveState.clearSaveFlag(kind);
      applySavedAddressToPoint({
        kind,
        address,
        selectSuggestion: route.selectSuggestion,
        setApartmentValue: (pointKind, apt) => form.setValue(APARTMENT_BY_KIND[pointKind], apt),
      });
    },
    handleSubmit: (event: FormEvent<HTMLFormElement>) => {
      if (placement.isPlacing.current) return event.preventDefault();
      params.waitNotice.clearEstimateWaitError();
      params.setIsAttempted(true);
      form.handleSubmit(event);
    },
    isSubmitting: form.isSubmitting || placement.isLeaving,
    addressErrors: {
      [ROUTE_POINT.PICKUP]: isAttempted ? getAddressError(points[ROUTE_POINT.PICKUP]) : null,
      [ROUTE_POINT.DELIVERY]: isAttempted ? getAddressError(points[ROUTE_POINT.DELIVERY]) : null,
    },
    packageError:
      isAttempted && packageForm.params === null ? CHECKOUT_TEXTS.PACKAGE_INVALID : null,
  };
}
