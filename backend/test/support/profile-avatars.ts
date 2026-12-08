import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import sharp from 'sharp';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { courierProfiles, userAvatars, users } from '@/database/schema';
import { ADMIN_ROUTES } from '@/modules/admin/constants/admin-users.constants';
import { MANAGER_COURIERS_ROUTES } from '@/modules/manager/constants/manager-couriers-map.constants';
import {
  PROFILE_AVATAR_FILE_FIELD,
  PROFILE_ROUTES,
} from '@/modules/profile/constants/profile.constants';
import { COOKIE_HEADER } from './auth';
import { COURIER_ACCOUNT, createCourier } from './couriers';
import { deleteApi, getApi } from './http';

const PROFILE_AVATAR_URL = `/${GLOBAL_PREFIX}/${PROFILE_ROUTES.BASE}/${PROFILE_ROUTES.AVATAR}`;

export { createMemoryStorageGateway } from './memory-storage';

export async function createTransparentPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 4, background: { r: 20, g: 140, b: 220, alpha: 0.5 } },
  })
    .png()
    .toBuffer();
}

export function uploadOwnAvatar(
  app: NestExpressApplication,
  cookies: string | null,
  buffer: Buffer,
  filename = 'avatar.png',
  fieldName = PROFILE_AVATAR_FILE_FIELD,
  withCsrf = true,
) {
  const req = request(app.getHttpServer()).post(PROFILE_AVATAR_URL);
  if (withCsrf) {
    req.set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE);
  }
  if (cookies !== null) {
    req.set(COOKIE_HEADER, cookies);
  }
  return req.attach(fieldName, buffer, filename);
}

export function deleteOwnAvatar(
  app: NestExpressApplication,
  cookies: string | null,
  withCsrf = true,
) {
  const req = withCsrf
    ? deleteApi(app, `${PROFILE_ROUTES.BASE}/${PROFILE_ROUTES.AVATAR}`)
    : request(app.getHttpServer()).delete(PROFILE_AVATAR_URL);

  return cookies === null ? req : req.set(COOKIE_HEADER, cookies);
}

export function getOwnAvatar(app: NestExpressApplication, cookies: string | null) {
  const req = getApi(app, `${PROFILE_ROUTES.BASE}/${PROFILE_ROUTES.AVATAR}`);
  return cookies === null ? req : req.set(COOKIE_HEADER, cookies);
}

export function getAdminUserAvatar(
  app: NestExpressApplication,
  cookies: string | null,
  userId: number,
) {
  const req = getApi(app, `${ADMIN_ROUTES.BASE}/${ADMIN_ROUTES.USERS}/${userId}/avatar`);
  return cookies === null ? req : req.set(COOKIE_HEADER, cookies);
}

export function getManagerCourierAvatar(
  app: NestExpressApplication,
  cookies: string | null,
  courierId: number,
) {
  const req = getApi(app, `${MANAGER_COURIERS_ROUTES.BASE}/${courierId}/avatar`);
  return cookies === null ? req : req.set(COOKIE_HEADER, cookies);
}

export async function findUserAvatarRow(db: Database, userId: number) {
  const [row] = await db
    .select({
      userId: userAvatars.userId,
      objectKey: userAvatars.objectKey,
      sizeBytes: userAvatars.sizeBytes,
      updatedAt: userAvatars.updatedAt,
    })
    .from(userAvatars)
    .where(eq(userAvatars.userId, userId));

  return row ?? null;
}

export async function findCourierProfileId(db: Database, userId: number): Promise<number | null> {
  const [row] = await db
    .select({ courierProfileId: courierProfiles.courierProfileId })
    .from(courierProfiles)
    .where(eq(courierProfiles.userId, userId));

  return row?.courierProfileId ?? null;
}

export async function createCourierWithProfile(
  app: NestExpressApplication,
  db: Database,
  suffix = '1',
): Promise<{ userId: number; courierProfileId: number; email: string; cookies: string }> {
  const email = `${ROLE.COURIER}.avatar.${suffix}@example.com`;
  const phone = `+37533${suffix.padStart(7, '1').slice(0, 7)}`;
  const cookies = await createCourier(app, db, { ...COURIER_ACCOUNT, email, phone });
  const [userRow] = await db
    .select({ userId: users.userId })
    .from(users)
    .where(eq(users.email, email));
  let courierProfileId = await findCourierProfileId(db, userRow.userId);
  if (courierProfileId === null) {
    const [inserted] = await db
      .insert(courierProfiles)
      .values({ userId: userRow.userId })
      .returning({ courierProfileId: courierProfiles.courierProfileId });
    courierProfileId = inserted.courierProfileId;
  }

  return { userId: userRow.userId, courierProfileId, email, cookies };
}
