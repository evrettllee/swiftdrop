import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { roles, users } from '@/database/schema';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import { PasswordService } from '@/modules/auth/services/password.service';
import { PROFILE_ROUTES } from '@/modules/profile/constants/profile.constants';
import {
  COOKIE_HEADER,
  postAuth,
  registerUser,
  sessionCookieHeader,
  validRegistration,
} from './auth';
import { getApi, patchApi, postApi } from './http';

export function extractOtp(text: string): string {
  const match = /\b(\d{6})\b/.exec(text);

  if (!match) {
    throw new Error('OTP code not found in mail');
  }

  return match[1];
}

export function getProfile(app: NestExpressApplication, cookies?: string) {
  const req = getApi(app, PROFILE_ROUTES.BASE);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function patchProfile(app: NestExpressApplication, cookies?: string) {
  const req = patchApi(app, PROFILE_ROUTES.BASE);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function postProfile(app: NestExpressApplication, subRoute: string, cookies?: string) {
  const req = postApi(app, `${PROFILE_ROUTES.BASE}/${subRoute}`);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export async function createRoleSession(
  app: NestExpressApplication,
  db: Database,
  role: RoleName,
  suffix = '1',
): Promise<{ userId: number; email: string; phone: string; cookies: string }> {
  const email = `${role}.profile.${suffix}@example.com`;
  const phoneDigits = `${ROLE.CLIENT === role ? '1' : ROLE.COURIER === role ? '2' : ROLE.MANAGER === role ? '3' : '4'}${suffix.padStart(6, '0')}`;
  const phone = `+37529${phoneDigits.slice(0, 7)}`;

  if (role === ROLE.CLIENT) {
    const reg = await registerUser(app, { ...validRegistration, email, phone });
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.userId, reg.body.user.userId));

    return { userId: reg.body.user.userId, email, phone, cookies: reg.cookies };
  }

  const [roleRow] = await db.select().from(roles).where(eq(roles.name, role));
  const passwordHash = await app.get(PasswordService).hash(validRegistration.password);
  const [inserted] = await db
    .insert(users)
    .values({
      roleId: roleRow.roleId,
      firstName: 'Иван',
      lastName: 'Тестов',
      email,
      phone,
      passwordHash,
      emailVerifiedAt: new Date(),
    })
    .returning();
  const loginRes = await postAuth(app, AUTH_ROUTES.LOGIN)
    .send({ email, password: validRegistration.password })
    .expect(HttpStatus.OK);

  return { userId: inserted.userId, email, phone, cookies: sessionCookieHeader(loginRes) };
}
