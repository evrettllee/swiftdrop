import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '@/shared/api';
import { at, managerOrder, MINUTE, START_MS } from './order-fixture';
import { getStatusLine, STATUS_LINE_TONE } from './status-line';

test('should show moderation status and expired moderation copy on awaiting confirmation', () => {
  const moderationOrder = managerOrder({
    status: ORDER_STATUS.AWAITING_CONFIRMATION,
    confirmationExpiresAt: at(6),
  });

  expect(
    getStatusLine({ order: moderationOrder, pickupEtaAt: null, nowMs: START_MS + MINUTE }),
  ).toEqual({
    tone: STATUS_LINE_TONE.WARNING,
    title: 'Заказ оплачен и требует подтверждения',
    text: 'Проверьте маршрут, посылку и данные заказа перед запуском поиска курьера.',
  });
  expect(
    getStatusLine({ order: moderationOrder, pickupEtaAt: null, nowMs: at(6).getTime() }),
  ).toEqual({
    tone: STATUS_LINE_TONE.WARNING,
    title: 'Время подтверждения истекло',
    text: 'Обновляем статус заказа.',
  });
});

test('should show manager rejection attribution and reason', () => {
  const rejected = managerOrder({
    status: ORDER_STATUS.REJECTED,
    rejectionReason: 'Опасный груз',
    history: [
      {
        status: ORDER_STATUS.REJECTED,
        changedAt: at(3),
        actor: 'staff',
        actorName: 'Ольга М.',
        comment: 'Опасный груз',
      },
    ],
  });

  expect(getStatusLine({ order: rejected, pickupEtaAt: null, nowMs: START_MS })).toEqual({
    tone: STATUS_LINE_TONE.DANGER,
    title: 'Заказ отклонён',
    text: 'Отклонён сотрудником в 14:50, Ольга М. Причина: Опасный груз',
  });
});
