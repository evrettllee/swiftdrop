import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import {
  emailVerificationTokens,
  oauthLinkRequests,
  passwordResetTokens,
  reauthTokens,
} from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { CourierLocationService } from '@/modules/couriers/services/courier-location.service';
import { createAdmin, findUserId, insertUser } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { addCourierSession } from '@test/support/assignment';
import { CAR, COURIER_ACCOUNT } from '@test/support/couriers';
import { MINSK_PICKUP } from '@test/support/fixtures';
import { resetServiceArea } from '@test/support/pricing';

describe('Admin delete auth challenges and courier location lock (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let admin: string;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    admin = await createAdmin(app, db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should delete owned auth challenges, preserve other users invites, and block pending location saves', async () => {
    const courier = await addCourierSession(app, db, COURIER_ACCOUNT, CAR, MINSK_PICKUP);
    const courierUserId = await findUserId(db, COURIER_ACCOUNT.email);
    const otherManagerId = await insertUser(db, {
      role: ROLE.MANAGER,
      email: 'other-manager@x.by',
      phone: '+375290009988',
    });
    const expiresAt = new Date(Date.now() + 3_600_000);
    await db.insert(emailVerificationTokens).values({
      userId: courierUserId,
      targetEmail: COURIER_ACCOUNT.email,
      challengeSalt: 'salt-ev',
      tokenHash: 'hash-ev-del',
      expiresAt,
    });
    await db.insert(reauthTokens).values({
      userId: courierUserId,
      operation: REAUTH_OPERATION.CHANGE_EMAIL,
      sourceEmail: COURIER_ACCOUNT.email,
      targetEmail: 'next@x.by',
      sessionHash: 'sess-del',
      challengeSalt: 'salt-re',
      otpHash: 'hash-re-del',
      expiresAt,
    });
    await db.insert(oauthLinkRequests).values({
      tokenHash: 'hash-ol-del',
      browserBindingHash: 'bind-ol-del',
      userId: courierUserId,
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'gid-del',
      sourceEmail: COURIER_ACCOUNT.email,
      expiresAt,
    });
    await db.insert(passwordResetTokens).values({
      userId: courierUserId,
      tokenHash: 'hash-pr-del',
      kind: TOKEN_KIND.RECOVERY,
      targetEmail: COURIER_ACCOUNT.email,
      expiresAt,
    });
    await db.insert(passwordResetTokens).values({
      userId: otherManagerId,
      createdBy: courierUserId,
      tokenHash: 'hash-pr-other',
      kind: TOKEN_KIND.INVITE,
      expiresAt,
    });

    await deleteAdminUser(app, admin, courierUserId).expect(HttpStatus.OK);

    expect(
      await db
        .select()
        .from(emailVerificationTokens)
        .where(eq(emailVerificationTokens.userId, courierUserId)),
    ).toEqual([]);
    expect(
      await db.select().from(reauthTokens).where(eq(reauthTokens.userId, courierUserId)),
    ).toEqual([]);
    expect(
      await db.select().from(oauthLinkRequests).where(eq(oauthLinkRequests.userId, courierUserId)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.userId, courierUserId)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.userId, otherManagerId)),
    ).toHaveLength(1);
    const locations = app.get(CourierLocationService);
    await expect(
      locations.save(courier.courierProfileId, { latitude: 53.91, longitude: 27.56 }),
    ).resolves.toBeNull();
  });
});
