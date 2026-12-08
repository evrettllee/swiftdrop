import { type FormEvent, useState } from 'react';
import { useEstimate } from '@/features/estimate-price';
import { readOrderDraft } from '@/features/order-draft';
import { usePackageForm } from '@/features/package-form';
import { useRouteAddresses } from '@/features/route-picker';
import type { SavedAddress } from '@/entities/saved-address';
import { ROUTE_POINT, type RoutePointKind } from '@/shared/config';
import { useForm } from '@/shared/lib/forms';
import { useAuthStore } from '@/shared/session';
import { CHECKOUT_FIELD } from '../config/checkout-form';
import { CHECKOUT_TEXTS } from '../config/texts';
import { buildCheckoutDraft, buildCheckoutInitialValues } from '../lib/checkout-draft';
import { buildOrderInput, getAddressError } from '../lib/order-input';
import { checkoutFormSchema, type CheckoutFormValues } from './checkout-form';
import { applySavedAddressToPoint } from './saved-address-picker';
import { useCheckoutSaveAddress } from './useCheckoutSaveAddress';
import { useDraftAutosave } from './useDraftAutosave';
import { usePlaceOrder } from './usePlaceOrder';

const APARTMENT_BY_KIND = {
  [ROUTE_POINT.PICKUP]: CHECKOUT_FIELD.PICKUP_APARTMENT,
  [ROUTE_POINT.DELIVERY]: CHECKOUT_FIELD.DELIVERY_APARTMENT,
} as const;

function resolvePoints(route: ReturnType<typeof useRouteAddresses>) {
  return {
    [ROUTE_POINT.PICKUP]: { point: route.pickup, parts: route.parts[ROUTE_POINT.PICKUP] },
    [ROUTE_POINT.DELIVERY]: { point: route.delivery, parts: route.parts[ROUTE_POINT.DELIVERY] },
  };
}

function buildCheckoutView(params: {
  route: ReturnType<typeof useRouteAddresses>;
  packageForm: ReturnType<typeof usePackageForm>;
  estimate: ReturnType<typeof useEstimate>;
  form: ReturnType<typeof useForm<typeof checkoutFormSchema>>;
  saveState: ReturnType<typeof useCheckoutSaveAddress>;
  placement: ReturnType<typeof usePlaceOrder>;
  points: ReturnType<typeof resolvePoints>;
  isAttempted: boolean;
  setIsAttempted: (attempted: boolean) => void;
}) {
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
    form,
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

export function useCheckout() {
  const [draft] = useState(readOrderDraft);
  const route = useRouteAddresses(draft.route ?? undefined);
  const packageForm = usePackageForm(draft.package ?? undefined);
  const estimate = useEstimate(route.pickup, route.delivery, packageForm.params);
  const [isAttempted, setIsAttempted] = useState(false);
  const placement = usePlaceOrder();
  const points = resolvePoints(route);
  const form = useForm({
    initialValues: buildCheckoutInitialValues(draft, useAuthStore.getState().user),
    schema: checkoutFormSchema,
    onSubmit: async (values: CheckoutFormValues) => {
      const input = buildOrderInput(
        points[ROUTE_POINT.PICKUP],
        points[ROUTE_POINT.DELIVERY],
        packageForm.params,
        values,
      );
      if (input !== null) {
        await saveState.persistChecked(values);
        await placement.placeOrder(input, stopAutosave);
      }
    },
  });
  const saveState = useCheckoutSaveAddress(points, {
    [ROUTE_POINT.PICKUP]: form.values[CHECKOUT_FIELD.PICKUP_APARTMENT] ?? '',
    [ROUTE_POINT.DELIVERY]: form.values[CHECKOUT_FIELD.DELIVERY_APARTMENT] ?? '',
  });
  const stopAutosave = useDraftAutosave(
    buildCheckoutDraft(route.values, packageForm.values, form.values),
  );

  return buildCheckoutView({
    route,
    packageForm,
    estimate,
    form,
    saveState,
    placement,
    points,
    isAttempted,
    setIsAttempted,
  });
}
