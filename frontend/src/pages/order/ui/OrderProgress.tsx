import { memo } from 'react';
import { buildOrderProgress, OrderProgressSteps } from '@/entities/order';
import { ORDER_STATUS, type OrderDetails } from '@/shared/api';
import { PROGRESS_ALIASES, PROGRESS_STEPS, PROGRESS_STOP_LABELS } from '../config/progress';
import { ORDER_DETAILS_TEXTS } from '../config/texts';

type OrderProgressProps = {
  order: OrderDetails;
};

export const OrderProgress = memo(function OrderProgress({ order }: OrderProgressProps) {
  const awaiting = ORDER_STATUS.AWAITING_CONFIRMATION;
  const hasModeration =
    order.status === ORDER_STATUS.PENDING ||
    order.status === awaiting ||
    order.history.some((entry) => entry.status === awaiting);
  const steps = buildOrderProgress(order, {
    steps: PROGRESS_STEPS.filter((step) => hasModeration || step.status !== awaiting),
    stopLabels: PROGRESS_STOP_LABELS,
    aliases: PROGRESS_ALIASES,
  });

  return <OrderProgressSteps title={ORDER_DETAILS_TEXTS.SECTION_PROGRESS} steps={steps} />;
});
