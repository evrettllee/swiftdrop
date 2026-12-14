import { useState } from 'react';
import { ESTIMATE_STATUS, useEstimate } from '@/features/estimate-price';
import { readOrderDraft } from '@/features/order-draft';
import { usePackageForm } from '@/features/package-form';
import { useRouteAddresses } from '@/features/route-picker';
import { ROUTE_POINT } from '@/shared/config';
import { useForm } from '@/shared/lib/forms';
import { useAuthStore } from '@/shared/session';
import { CHECKOUT_FIELD } from '../config/checkout-form';
import { CHECKOUT_TEXTS } from '../config/texts';
import { buildCheckoutDraft, buildCheckoutInitialValues } from '../lib/checkout-draft';
import { buildOrderInput } from '../lib/order-input';
import { buildCheckoutView, resolveCheckoutPoints } from './build-checkout-view';
import { checkoutFormSchema, type CheckoutFormValues } from './checkout-form';
import { useCheckoutSaveAddress } from './useCheckoutSaveAddress';
import { useDraftAutosave } from './useDraftAutosave';
import { usePlaceOrder } from './usePlaceOrder';

function useEstimateWaitNotice(estimateStatus: ReturnType<typeof useEstimate>['status']) {
  const [submittedWhileLoading, setSubmittedWhileLoading] = useState(false);
  const [prevEstimateStatus, setPrevEstimateStatus] = useState(estimateStatus);

  if (prevEstimateStatus !== estimateStatus) {
    setPrevEstimateStatus(estimateStatus);
    if (submittedWhileLoading && estimateStatus !== ESTIMATE_STATUS.LOADING) {
      setSubmittedWhileLoading(false);
    }
  }

  return {
    estimateWaitError:
      submittedWhileLoading && estimateStatus === ESTIMATE_STATUS.LOADING
        ? CHECKOUT_TEXTS.WAIT_FOR_ESTIMATE
        : null,
    markSubmittedWhileLoading: () => setSubmittedWhileLoading(true),
    clearEstimateWaitError: () => setSubmittedWhileLoading(false),
  };
}

export function useCheckout() {
  const [draft] = useState(readOrderDraft);
  const route = useRouteAddresses(draft.route ?? undefined);
  const packageForm = usePackageForm(draft.package ?? undefined);
  const estimate = useEstimate(route.pickup, route.delivery, packageForm.params);
  const [isAttempted, setIsAttempted] = useState(false);
  const waitNotice = useEstimateWaitNotice(estimate.status);
  const placement = usePlaceOrder();
  const points = resolveCheckoutPoints(route);

  const form = useForm({
    initialValues: buildCheckoutInitialValues(draft, useAuthStore.getState().user),
    schema: checkoutFormSchema,
    onSubmit: async (values: CheckoutFormValues) => {
      const pickup = points[ROUTE_POINT.PICKUP];
      const delivery = points[ROUTE_POINT.DELIVERY];
      const input = buildOrderInput(pickup, delivery, packageForm.params, values);
      if (input === null) return;
      if (estimate.status !== ESTIMATE_STATUS.READY) {
        if (estimate.status === ESTIMATE_STATUS.LOADING) waitNotice.markSubmittedWhileLoading();
        return;
      }
      const { price, currency } = estimate.estimate;
      await saveState.persistChecked(values);
      await placement.placeOrder(input, { price, currency }, stopAutosave);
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
    waitNotice,
  });
}
