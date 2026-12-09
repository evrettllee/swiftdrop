import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { TICKET_TOPIC } from '@/common/enums/support-ticket.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { SUPPORT_ROUTES } from '@/modules/support/constants/support.constants';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { insertNotificationRow, listDbUserNotifications } from '@test/support/notifications';
import { createRoleSession } from '@test/support/profile';
import {
  postStaffMessage,
  postTicket,
  postTicketAction,
  postTicketMessage,
} from '@test/support/support-tickets';

describe('Persistent support ticket notifications (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should notify only appropriate managers and author without duplicating chat category', async () => {
    const author = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const participatingManager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    const uninvolvedManager = await createRoleSession(app, db, ROLE.MANAGER, '2');

    const created = await postTicket(app, author.cookies, {
      topic: TICKET_TOPIC.OTHER,
      subject: 'Вопрос',
      message: 'Детали вопроса',
    }).expect(HttpStatus.CREATED);
    const ticketId = created.body.id;

    const pmAfterCreate = await listDbUserNotifications(db, participatingManager.userId);
    const umAfterCreate = await listDbUserNotifications(db, uninvolvedManager.userId);
    expect(pmAfterCreate.map((row) => row.eventType)).toEqual([
      NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CREATED,
    ]);
    expect(umAfterCreate.map((row) => row.eventType)).toEqual([
      NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CREATED,
    ]);
    expect(await listDbUserNotifications(db, author.userId)).toHaveLength(0);

    await postTicketMessage(app, author.cookies, ticketId, 'Дополнение автора').expect(
      HttpStatus.CREATED,
    );
    expect(await listDbUserNotifications(db, uninvolvedManager.userId)).toHaveLength(1);

    await postStaffMessage(app, participatingManager.cookies, ticketId, 'Ответ менеджера').expect(
      HttpStatus.CREATED,
    );
    await postTicketMessage(app, author.cookies, ticketId, 'Уточнение клиента').expect(
      HttpStatus.CREATED,
    );
    await postTicketAction(app, author.cookies, SUPPORT_ROUTES.CLOSE, ticketId).expect(
      HttpStatus.OK,
    );

    const pmTypes = (await listDbUserNotifications(db, participatingManager.userId)).map(
      (row) => row.eventType,
    );
    expect(pmTypes).toContain(NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY);
    expect(pmTypes).toContain(NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CLOSED);
    expect(
      pmAfterCreate.every(
        (row) =>
          row.category === NOTIFICATION_CATEGORY.SUPPORT &&
          row.body.includes('№') &&
          !/#\d+/.test(row.body),
      ),
    ).toBe(true);
    expect(await listDbUserNotifications(db, uninvolvedManager.userId)).toHaveLength(1);

    const authorTypes = (await listDbUserNotifications(db, author.userId)).map(
      (row) => row.eventType,
    );
    expect(authorTypes).toEqual([NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY]);
  });

  it('should enforce unique user+eventKey and non-empty check constraints at DB level', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '4');

    await insertNotificationRow(db, {
      userId: client.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
      title: 'Ok',
      body: 'Valid',
      eventKey: 'dup_key',
    });
    await expect(
      insertNotificationRow(db, {
        userId: client.userId,
        category: NOTIFICATION_CATEGORY.ORDERS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
        title: 'Ok 2',
        body: 'Valid 2',
        eventKey: 'dup_key',
      }),
    ).rejects.toThrow();
    await expect(
      insertNotificationRow(db, {
        userId: client.userId,
        category: NOTIFICATION_CATEGORY.ORDERS,
        eventType: NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED,
        title: '',
        body: 'Valid',
      }),
    ).rejects.toThrow();
  });
});
