import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import { createAdmin } from '@test/support/admin';
import { postBlock } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { sortedStatuses } from '@test/support/http';
import {
  createInvitedStaff,
  issueLink,
  NEW_PASSWORD,
  postPasswordLink,
} from '@test/support/password-links';

const ATTEMPTS = 2;

describe('Setting a password through a link at the same time (e2e)', () => {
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

  it('should let exactly one of two requests through when both use the same link', async () => {
    const courier = await createInvitedStaff(db, ROLE.COURIER);
    const token = await issueLink(app, courier.userId, TOKEN_KIND.INVITE);

    const responses = await Promise.all(
      Array.from({ length: ATTEMPTS }, () => postPasswordLink(app, token, NEW_PASSWORD)),
    );

    expect(sortedStatuses(responses)).toEqual([HttpStatus.OK, HttpStatus.NOT_FOUND]);
  });

  it('should not deadlock when password reset and admin block race on the same user', async () => {
    const admin = await createAdmin(app, db);
    const courier = await createInvitedStaff(db, ROLE.COURIER);
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date(), lastLoginAt: new Date(), passwordHash: 'hash' })
      .where(eq(users.userId, courier.userId));
    const token = await issueLink(app, courier.userId, TOKEN_KIND.RECOVERY, courier.email);

    const [linkResponse, blockResponse] = await Promise.all([
      postPasswordLink(app, token, NEW_PASSWORD),
      postBlock(app, admin, courier.userId),
    ]);

    expect([HttpStatus.OK, HttpStatus.NOT_FOUND]).toContain(linkResponse.status);
    expect(blockResponse.status).toBe(HttpStatus.OK);
  });
});
