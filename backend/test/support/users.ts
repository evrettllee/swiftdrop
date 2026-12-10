import type { NestExpressApplication } from '@nestjs/platform-express';
import { hash } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import type { ROLE, RoleName } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { roles, userOauthAccounts, users } from '@/database/schema';
import { TokensService } from '@/modules/auth/services/tokens.service';
import { sessionCookiesFromTokens, validRegistration } from './auth';

type Account = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
};

export const MANAGER_ACCOUNT: Account = {
  firstName: 'Елена',
  lastName: 'Жукова',
  email: 'manager@example.com',
  phone: '+375297778899',
  password: validRegistration.password,
};

export const SECOND_MANAGER_ACCOUNT: Account = {
  ...MANAGER_ACCOUNT,
  email: 'manager2@example.com',
  phone: '+375297770000',
};

export const ADMIN_ACCOUNT: Account = {
  firstName: 'Сергей',
  lastName: 'Лебедев',
  email: 'admin@example.com',
  phone: '+375256667788',
  password: validRegistration.password,
};

export function findUsers(db: Database) {
  return db.select().from(users);
}

export function findLinks(db: Database) {
  return db.select().from(userOauthAccounts);
}

export async function blockUser(db: Database, email: string): Promise<void> {
  await db.update(users).set({ isBlocked: true }).where(eq(users.email, email));
}

// Staff accounts are not registered through the API, so the account is written straight to the
// database with its role and issued session cookies directly without consuming login throttle slots.
export async function createUserWithRole(
  app: NestExpressApplication,
  db: Database,
  account: Account,
  role: Exclude<RoleName, typeof ROLE.CLIENT>,
): Promise<string> {
  const { password, ...profile } = account;
  const [userRole] = await db
    .select({ roleId: roles.roleId })
    .from(roles)
    .where(eq(roles.name, role));

  const [createdUser] = await db
    .insert(users)
    .values({
      ...profile,
      roleId: userRole.roleId,
      passwordHash: await hash(password),
      emailVerifiedAt: new Date(),
      lastLoginAt: new Date(),
    })
    .returning();

  const { accessToken, refreshToken } = await app
    .get(TokensService)
    .issueSessionTokens(createdUser, role);

  return sessionCookiesFromTokens(accessToken, refreshToken);
}
