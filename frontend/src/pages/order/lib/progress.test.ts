import { expect, test } from '@playwright/test';
import { buildOrderProgress } from '@/entities/order';
import { ORDER_STATUS } from '@/shared/api';
import { PROGRESS_ALIASES, PROGRESS_STEPS, PROGRESS_STOP_LABELS } from '../config/progress';
import { at, order } from './status-line-fixture';

function clientSteps(details: ReturnType<typeof order>) {
  const awaiting = ORDER_STATUS.AWAITING_CONFIRMATION;
  const hasModeration =
    details.status === ORDER_STATUS.PENDING ||
    details.status === awaiting ||
    details.history.some((entry) => entry.status === awaiting);

  return buildOrderProgress(details, {
    steps: PROGRESS_STEPS.filter((step) => hasModeration || step.status !== awaiting),
    stopLabels: PROGRESS_STOP_LABELS,
    aliases: PROGRESS_ALIASES,
  });
}

test('should show moderation step for awaiting_confirmation without marking confirmed done on rejection', () => {
  const moderating = order(
    ORDER_STATUS.AWAITING_CONFIRMATION,
    {},
    { [ORDER_STATUS.AWAITING_CONFIRMATION]: 60_000 },
  );
  expect(clientSteps(moderating).map((step) => [step.key, step.state])).toEqual([
    [ORDER_STATUS.PENDING, 'done'],
    [ORDER_STATUS.AWAITING_CONFIRMATION, 'current'],
    [ORDER_STATUS.CONFIRMED, 'todo'],
    [ORDER_STATUS.COURIER_ASSIGNED, 'todo'],
    [ORDER_STATUS.PICKED_UP, 'todo'],
    [ORDER_STATUS.IN_TRANSIT, 'todo'],
    [ORDER_STATUS.DELIVERED, 'todo'],
  ]);

  const rejected = order(
    ORDER_STATUS.REJECTED,
    {},
    { [ORDER_STATUS.AWAITING_CONFIRMATION]: 60_000, [ORDER_STATUS.REJECTED]: 120_000 },
  );
  expect(clientSteps(rejected).map((step) => [step.key, step.state])).toEqual([
    [ORDER_STATUS.PENDING, 'done'],
    [ORDER_STATUS.AWAITING_CONFIRMATION, 'done'],
    [ORDER_STATUS.REJECTED, 'stopped'],
  ]);
});

test('should omit moderation step for legacy pre-moderation orders without awaiting_confirmation history', () => {
  const legacy = order(
    ORDER_STATUS.DELIVERED,
    { deliveredAt: at(180_000) } as Partial<ReturnType<typeof order>>,
    { [ORDER_STATUS.CONFIRMED]: 60_000, [ORDER_STATUS.DELIVERED]: 180_000 },
  );

  expect(clientSteps(legacy).map((step) => step.key)).not.toContain(
    ORDER_STATUS.AWAITING_CONFIRMATION,
  );
});
