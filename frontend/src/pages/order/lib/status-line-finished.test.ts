import { expect, test } from '@playwright/test';
import {
  ORDER_CANCELLED_BY,
  ORDER_STATUS,
  type OrderDetails,
  PAYMENT_REFUND_STATUS,
  PAYMENT_STATUS,
} from '@/shared/api';
import { formatTime } from '@/shared/lib/format';
import { at, line, MINUTE, order, paid, refunded } from './status-line-fixture';

test('should tell the time of the delivery and the recipient with a check', () => {
  const delivered = order(ORDER_STATUS.DELIVERED, paid, { [ORDER_STATUS.DELIVERED]: 51 * MINUTE });

  expect(line(delivered)).toEqual({
    icon: 'check-circle',
    title: `Доставлен в ${formatTime(at(51 * MINUTE))}`,
    text: 'Получатель: Ирина Козлова',
  });
});

test('should tell why the order was cancelled and show truthful refund lifecycle state', () => {
  const { CLIENT, SYSTEM, STAFF } = ORDER_CANCELLED_BY;
  const cancelled = (cancelledBy: OrderDetails['cancelledBy'], changes = {}) =>
    line(order(ORDER_STATUS.CANCELLED, { ...changes, cancelledBy }));

  expect(cancelled(CLIENT, refunded)).toEqual({
    icon: 'x-circle',
    title: 'Заказ отменён',
    text: 'Возврат средств выполнен.',
  });
  expect(cancelled(SYSTEM, refunded).text).toBe('Возврат средств выполнен.');
  expect(cancelled(SYSTEM, paid).text).toBe('Возврат средств ожидает подтверждения.');
  expect(
    cancelled(SYSTEM, {
      payment: { ...paid.payment, refundStatus: PAYMENT_REFUND_STATUS.PENDING },
    }).text,
  ).toBe('Возврат средств обрабатывается.');
  expect(
    cancelled(SYSTEM, {
      payment: { ...paid.payment, refundStatus: PAYMENT_REFUND_STATUS.REQUIRES_ACTION },
    }).text,
  ).toBe(
    'Для завершения возврата средств требуется дополнительное подтверждение. Обратитесь в поддержку.',
  );
  expect(
    cancelled(SYSTEM, {
      payment: { ...paid.payment, refundStatus: PAYMENT_REFUND_STATUS.FAILED },
    }).text,
  ).toBe('Не удалось выполнить возврат средств. Обратитесь в поддержку.');
  expect(
    cancelled(SYSTEM, {
      payment: { ...paid.payment, refundRequiresReview: true },
    }).text,
  ).toBe('Не удалось выполнить возврат средств. Обратитесь в поддержку.');
  expect(
    cancelled(SYSTEM, {
      ...refunded,
      cancelReason: 'Не удалось найти свободного курьера за отведённое время.',
    }).text,
  ).toBe('Не удалось найти свободного курьера за отведённое время. Возврат средств выполнен.');
  expect(
    cancelled(SYSTEM, {
      ...paid,
      cancelReason: 'Не удалось найти свободного курьера за отведённое время.',
    }).text,
  ).toBe(
    'Не удалось найти свободного курьера за отведённое время. Возврат средств ожидает подтверждения.',
  );
  expect(cancelled(CLIENT, paid).text).toBe('Возврат средств ожидает подтверждения.');
  expect(cancelled(STAFF, { ...paid, cancelReason: 'Нет связи с получателем.' }).text).toBe(
    'Нет связи с получателем. Возврат средств ожидает подтверждения.',
  );
  expect([SYSTEM, CLIENT, STAFF].map((by) => cancelled(by).text)).toEqual([
    'Не оплачен за 30 минут',
    'Деньги не списаны.',
    'Деньги не списаны.',
  ]);
});

test('should show truthful refund state for a rejected order only when it was paid or refunded', () => {
  expect(line(order(ORDER_STATUS.REJECTED, paid))).toEqual({
    icon: 'x-circle',
    title: 'Заказ отклонён',
    text: 'Возврат средств ожидает подтверждения.',
  });
  expect(
    line(
      order(ORDER_STATUS.REJECTED, {
        payment: { ...paid.payment, status: PAYMENT_STATUS.REFUNDED },
      }),
    ).text,
  ).toBe('Возврат средств выполнен.');
  expect(
    line(
      order(ORDER_STATUS.REJECTED, {
        ...refunded,
        rejectionReason: 'Товар запрещён к перевозке.',
      }),
    ),
  ).toEqual({
    icon: 'x-circle',
    title: 'Заказ отклонён',
    text: 'Товар запрещён к перевозке. Возврат средств выполнен.',
  });
  expect(line(order(ORDER_STATUS.REJECTED)).text).toBeNull();
});
