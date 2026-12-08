import { InternalServerErrorException } from '@nestjs/common';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { validateNotificationInput } from './notifications-validation';

describe('validateNotificationInput', () => {
  it('should normalize valid inputs and reject blank or oversized fields', () => {
    expect(
      validateNotificationInput({
        userId: 5,
        category: NOTIFICATION_CATEGORY.ORDERS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
        title: ' Заказ подтверждён ',
        body: ' Тест ',
        payload: { orderId: 10 },
        eventKey: ' order_status:1 ',
      }),
    ).toEqual({
      userId: 5,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'Заказ подтверждён',
      body: 'Тест',
      payload: { orderId: 10 },
      eventKey: 'order_status:1',
    });

    expect(() =>
      validateNotificationInput({
        userId: 5,
        category: NOTIFICATION_CATEGORY.ORDERS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
        title: '   ',
        body: 'Текст',
        eventKey: 'k1',
      }),
    ).toThrow(InternalServerErrorException);

    expect(() =>
      validateNotificationInput({
        userId: 5,
        category: NOTIFICATION_CATEGORY.ORDERS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
        title: 'Заголовок',
        body: 'а'.repeat(301),
        eventKey: 'k1',
      }),
    ).toThrow(InternalServerErrorException);

    const invalidRuntimeInput: Parameters<typeof validateNotificationInput>[0] = JSON.parse(
      JSON.stringify({
        userId: 5,
        category: NOTIFICATION_CATEGORY.ORDERS,
        eventType: 'unknown_event_type',
        title: 'Заголовок',
        body: 'Текст',
        eventKey: 'k1',
      }),
    );

    expect(() => validateNotificationInput(invalidRuntimeInput)).toThrow(
      InternalServerErrorException,
    );
  });
});
