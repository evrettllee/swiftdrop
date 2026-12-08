import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { roles, users } from '@/database/schema';
import { ImageAdmissionService } from '@/integrations/media/services/image-admission.service';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { SUPPORT_ROUTES } from '@/modules/support/constants/support.constants';
import { SupportEventsService } from '@/modules/support/services/support-events.service';
import { createTestApp } from '@test/support/app';
import { createSolidPng } from '@test/support/chat-images';
import { resetTestData } from '@test/support/database';
import { createMemoryStorageGateway } from '@test/support/memory-storage';
import { createRoleSession } from '@test/support/profile';
import {
  postAuthorMessageMultipart,
  postStaffMessageMultipart,
  postTicketMultipart,
} from '@test/support/support-attachments';
import { postTicket, postTicketAction } from '@test/support/support-tickets';

describe('Support ticket photo attachments pre-buffer guard, lock revalidation, and commit safety (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let admission: ImageAdmissionService;
  let events: SupportEventsService;
  let notifications: NotificationsService;
  const memoryStorage = createMemoryStorageGateway();

  beforeAll(async () => {
    app = await createTestApp([{ token: StorageGateway, useValue: memoryStorage.gateway }]);
    db = app.get<Database>(DRIZZLE);
    admission = app.get(ImageAdmissionService);
    events = app.get(SupportEventsService);
    notifications = app.get(NotificationsService);
  });

  beforeEach(async () => {
    memoryStorage.reset();
    jest.restoreAllMocks();
    await resetTestData(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should reject closed or foreign tickets before acquiring upload admission', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const stranger = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const created = await postTicket(app, client.cookies, {
      topic: 'account',
      message: 'Ок',
    }).expect(HttpStatus.CREATED);
    const ticketId = created.body.id as number;
    const png = await createSolidPng(8, 8);
    const admitSpy = jest.spyOn(admission, 'admit');

    await postAuthorMessageMultipart(app, stranger.cookies, ticketId, undefined, [
      { buffer: png, filename: 's.png' },
    ]).expect(HttpStatus.NOT_FOUND);
    await postTicketAction(app, client.cookies, SUPPORT_ROUTES.CLOSE, ticketId).expect(
      HttpStatus.OK,
    );
    await postAuthorMessageMultipart(app, client.cookies, ticketId, undefined, [
      { buffer: png, filename: 'c.png' },
    ]).expect(HttpStatus.CONFLICT);

    expect(admitSpy).not.toHaveBeenCalled();
    expect(memoryStorage.objects.size).toBe(0);
  });

  it('should clean up objects when author is blocked, anonymized, or staff loses role mid-upload', async () => {
    const blockedUser = await createRoleSession(app, db, ROLE.CLIENT, '1');
    const anonUser = await createRoleSession(app, db, ROLE.CLIENT, '2');
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '1');
    const created = await postTicket(app, blockedUser.cookies, {
      topic: 'payment',
      message: 'Ок',
    }).expect(HttpStatus.CREATED);
    const ticketId = created.body.id as number;
    const png = await createSolidPng(8, 8);

    const blockSpy = jest
      .spyOn(memoryStorage.gateway, 'uploadStream')
      .mockImplementationOnce(async (input) => {
        await db.update(users).set({ isBlocked: true }).where(eq(users.userId, blockedUser.userId));
        blockSpy.mockRestore();
        return memoryStorage.gateway.uploadStream(input);
      });
    await postAuthorMessageMultipart(app, blockedUser.cookies, ticketId, undefined, [
      { buffer: png, filename: 'b.png' },
    ]).expect(HttpStatus.UNAUTHORIZED);
    expect(memoryStorage.objects.size).toBe(0);

    const anonSpy = jest
      .spyOn(memoryStorage.gateway, 'uploadStream')
      .mockImplementationOnce(async (input) => {
        await db
          .update(users)
          .set({ deletedAt: new Date() })
          .where(eq(users.userId, anonUser.userId));
        anonSpy.mockRestore();
        return memoryStorage.gateway.uploadStream(input);
      });
    await postTicketMultipart(app, anonUser.cookies, { topic: 'account' }, [
      { buffer: png, filename: 'd.png' },
    ]).expect(HttpStatus.UNAUTHORIZED);
    expect(memoryStorage.objects.size).toBe(0);

    const [clientRole] = await db
      .select({ roleId: roles.roleId })
      .from(roles)
      .where(eq(roles.name, ROLE.CLIENT));
    const roleSpy = jest
      .spyOn(memoryStorage.gateway, 'uploadStream')
      .mockImplementationOnce(async (input) => {
        await db
          .update(users)
          .set({ roleId: clientRole.roleId })
          .where(eq(users.userId, manager.userId));
        roleSpy.mockRestore();
        return memoryStorage.gateway.uploadStream(input);
      });
    await postStaffMessageMultipart(app, manager.cookies, ticketId, undefined, [
      { buffer: png, filename: 'm.png' },
    ]).expect(HttpStatus.FORBIDDEN);
    expect(memoryStorage.objects.size).toBe(0);
  });

  it('should succeed on post-commit publish errors and retain objects on uncertain commit', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '3');
    const png = await createSolidPng(8, 8);

    jest.spyOn(events, 'publish').mockImplementationOnce(() => {
      throw new Error('socket error');
    });
    jest.spyOn(notifications, 'publish').mockImplementationOnce(() => {
      throw new Error('notification error');
    });
    const ok = await postTicketMultipart(app, client.cookies, { topic: 'account' }, [
      { buffer: png, filename: 'ok.png' },
    ]).expect(HttpStatus.CREATED);
    expect(ok.body.lastMessage.attachmentCount).toBe(1);
    expect(memoryStorage.objects.size).toBe(1);

    const spy = jest.spyOn(db, 'transaction').mockImplementationOnce(async (work, config) => {
      spy.mockRestore();
      await db.transaction(work, config);
      throw new Error('Connection terminated unexpectedly');
    });
    await postAuthorMessageMultipart(app, client.cookies, ok.body.id, undefined, [
      { buffer: png, filename: 'uncertain.png' },
    ]).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(memoryStorage.objects.size).toBe(2);
  });
});
