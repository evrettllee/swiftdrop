import {
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { and, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT, ROW_LOCK_NO_KEY_UPDATE } from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import type { RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { roles, userAvatars, users } from '@/database/schema';
import { USERS_CONFLICT_MESSAGES, USERS_ERROR_MESSAGES } from '../constants/users.constants';
import type { CreateUserInput, User, UserWithRole } from '../types/users.types';

@Injectable()
export class UsersService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findByEmail(email: string): Promise<UserWithRole | null> {
    return this.findActiveWithRole(eq(users.email, email));
  }

  async findById(userId: number): Promise<UserWithRole | null> {
    return this.findActiveWithRole(eq(users.userId, userId));
  }

  async findAnyById(userId: number): Promise<UserWithRole | null> {
    const [row] = await this.db
      .select({ user: users, roleName: roles.name, avatarUpdatedAt: userAvatars.updatedAt })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.roleId))
      .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .where(eq(users.userId, userId))
      .limit(SINGLE_ROW_LIMIT);

    return row
      ? { ...row.user, roleName: row.roleName, avatarUpdatedAt: row.avatarUpdatedAt ?? null }
      : null;
  }

  async lockActiveById(userId: number, tx: Transaction): Promise<UserWithRole | null> {
    return this.lockActiveWithRole(eq(users.userId, userId), tx);
  }

  async lockActiveByEmail(email: string, tx: Transaction): Promise<UserWithRole | null> {
    return this.lockActiveWithRole(eq(users.email, email), tx);
  }

  async create(input: CreateUserInput, executor: Database | Transaction = this.db): Promise<User> {
    const { roleName, ...fields } = input;
    const roleId = await this.findRoleId(roleName);
    const createdUser = await this.insertUser({ ...fields, roleId }, executor);

    return createdUser;
  }

  async updateFields(
    userId: number,
    values: Partial<Pick<User, 'firstName' | 'lastName' | 'phone'>>,
    executor: Database | Transaction = this.db,
  ): Promise<void> {
    try {
      await executor.update(users).set(values).where(eq(users.userId, userId));
    } catch (error) {
      throw this.toConflictException(error);
    }
  }

  async changeRole(
    userId: number,
    roleName: RoleName,
    executor: Database | Transaction = this.db,
  ): Promise<void> {
    const roleId = await this.findRoleId(roleName);

    await executor.update(users).set({ roleId }).where(eq(users.userId, userId));
  }

  async markSignedIn(userId: number): Promise<void> {
    await this.db
      .update(users)
      .set({ lastLoginAt: sql`now()` })
      .where(eq(users.userId, userId));
  }

  private async findActiveWithRole(condition: SQL): Promise<UserWithRole | null> {
    const [row] = await this.db
      .select({ user: users, roleName: roles.name, avatarUpdatedAt: userAvatars.updatedAt })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.roleId))
      .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .where(and(condition, isNull(users.deletedAt)))
      .limit(SINGLE_ROW_LIMIT);

    return row
      ? { ...row.user, roleName: row.roleName, avatarUpdatedAt: row.avatarUpdatedAt ?? null }
      : null;
  }

  private async lockActiveWithRole(condition: SQL, tx: Transaction): Promise<UserWithRole | null> {
    const [row] = await tx
      .select({ user: users, roleName: roles.name, avatarUpdatedAt: userAvatars.updatedAt })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.roleId))
      .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .where(and(condition, isNull(users.deletedAt)))
      .limit(SINGLE_ROW_LIMIT)
      .for(ROW_LOCK_NO_KEY_UPDATE, { of: users });

    return row
      ? { ...row.user, roleName: row.roleName, avatarUpdatedAt: row.avatarUpdatedAt ?? null }
      : null;
  }

  private async insertUser(
    values: typeof users.$inferInsert,
    executor: Database | Transaction,
  ): Promise<User> {
    try {
      const [createdUser] = await executor.insert(users).values(values).returning();

      return createdUser;
    } catch (error) {
      throw this.toConflictException(error);
    }
  }

  // Unique violations become 409 with a field-specific message; other errors pass through.
  private toConflictException(error: unknown): unknown {
    const constraint = getUniqueViolationConstraint(error);
    const message = constraint === null ? undefined : USERS_CONFLICT_MESSAGES[constraint];

    return message === undefined ? error : new ConflictException(message);
  }

  private async findRoleId(roleName: RoleName): Promise<number> {
    const [role] = await this.db
      .select({ roleId: roles.roleId })
      .from(roles)
      .where(eq(roles.name, roleName))
      .limit(SINGLE_ROW_LIMIT);

    if (!role) {
      throw new InternalServerErrorException(USERS_ERROR_MESSAGES.ROLE_NOT_FOUND);
    }

    return role.roleId;
  }
}
