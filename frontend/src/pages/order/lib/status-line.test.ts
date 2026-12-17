import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '@/shared/api';
import { formatTime } from '@/shared/lib/format';
import { at, line, MINUTE, NOW_MS, order } from './status-line-fixture';

const deadline = formatTime(at(30 * MINUTE));

test('should ask to pay with a clock, tell a failed payment with a cross, a check without', () => {
  const pending = order(ORDER_STATUS.PENDING);

  expect(line(pending)).toEqual({
    icon: 'clock',
    title: 'Заказ ждёт оплаты',
    text: `Оплатите до ${deadline}, иначе заказ отменится автоматически.`,
  });
  expect(line(pending, {}, { isChecking: false, isFailed: true })).toMatchObject({
    icon: 'x-circle',
    title: 'Платёж не прошёл',
  });
  expect(line(pending, {}, { isChecking: true, isFailed: false })).toMatchObject({
    icon: null,
    title: 'Проверяем оплату',
  });
});

test('should search for a courier without an icon and distinguish confirmed, manual, and expired states', () => {
  expect(line(order(ORDER_STATUS.CONFIRMED))).toEqual({
    icon: null,
    title: 'Ищем курьера',
    text: 'Как только курьер примет заказ, он появится на карте.',
  });
  expect(line(order(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT))).toEqual({
    icon: null,
    title: 'Менеджер подбирает курьера',
    text: 'Как только курьер примет заказ, он появится на карте.',
  });
  expect(
    line(order(ORDER_STATUS.CONFIRMED, { assignmentExpiresAt: new Date(NOW_MS + 60_000) })),
  ).toEqual({
    icon: null,
    title: 'Ищем курьера',
    text: 'Если курьер не найдётся, заказ будет отменён, а деньги возвращены.',
  });
  expect(
    line(
      order(ORDER_STATUS.CONFIRMED, {
        autoSearchEndsAt: new Date(NOW_MS),
        assignmentExpiresAt: new Date(NOW_MS + 60_000),
      }),
    ),
  ).toEqual({
    icon: null,
    title: 'Менеджер подбирает курьера',
    text: 'Автоматический поиск завершён, менеджер подбирает курьера вручную. Если курьер не найдётся, заказ отменится автоматически, а деньги вернутся.',
  });
  expect(
    line(order(ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT, { assignmentExpiresAt: new Date(NOW_MS) })),
  ).toEqual({
    icon: null,
    title: 'Время поиска истекло',
    text: 'Обновляем статус заказа.',
  });
});

test('should show moderation status and expired moderation copy on awaiting confirmation', () => {
  expect(line(order(ORDER_STATUS.AWAITING_CONFIRMATION))).toEqual({
    icon: null,
    title: 'Заказ оплачен и ожидает подтверждения менеджером.',
    text: 'Как только менеджер подтвердит заказ, начнётся поиск курьера.',
  });
  expect(
    line(
      order(ORDER_STATUS.AWAITING_CONFIRMATION, {
        confirmationExpiresAt: new Date(NOW_MS + 60_000),
      }),
    ),
  ).toEqual({
    icon: null,
    title: 'Заказ оплачен и ожидает подтверждения менеджером.',
    text: 'Если менеджер не успеет подтвердить заказ, он будет отменён автоматически, а деньги вернутся.',
  });
  expect(
    line(order(ORDER_STATUS.AWAITING_CONFIRMATION, { confirmationExpiresAt: new Date(NOW_MS) })),
  ).toEqual({
    icon: null,
    title: 'Время подтверждения истекло',
    text: 'Обновляем статус заказа.',
  });
});

test('should count the minutes to the pickup up and give the delivery time under them', () => {
  const assigned = order(ORDER_STATUS.COURIER_ASSIGNED);

  expect(line(assigned, { pickupEtaAt: new Date(NOW_MS + 6 * MINUTE + 10_000) })).toEqual({
    icon: null,
    title: 'Курьер приедет за посылкой через 7 мин',
    text: `Доставка ориентировочно к ${formatTime(at(58 * MINUTE))}`,
  });
  expect(line(assigned)).toEqual({
    icon: null,
    title: `Доставка ориентировочно к ${formatTime(at(58 * MINUTE))}`,
    text: null,
  });
});

test('should count the minutes to the delivery once the parcel is on its way', () => {
  for (const status of [ORDER_STATUS.PICKED_UP, ORDER_STATUS.IN_TRANSIT]) {
    expect(line(order(status), { estimatedDeliveryAt: new Date(NOW_MS + 12 * MINUTE) })).toEqual({
      icon: null,
      title: 'Курьер привезёт посылку через 12 мин',
      text: `Доставка ориентировочно к ${formatTime(new Date(NOW_MS + 12 * MINUTE))}`,
    });
  }
});

test('should say the connection is lost with the minutes since the last position', () => {
  const stale = { isPositionStale: true, positionReceivedAt: NOW_MS - 2 * MINUTE - 5_000 };

  expect(line(order(ORDER_STATUS.IN_TRANSIT), stale)).toEqual({
    icon: 'wifi-x',
    title: 'Нет связи с курьером',
    text: 'Обновлено 2 мин назад. Время уточнится, когда связь вернётся.',
  });
});
