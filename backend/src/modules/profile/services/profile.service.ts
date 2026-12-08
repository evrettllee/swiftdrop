import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ROW_LOCK_NO_KEY_UPDATE } from '@/common/constants/database.constants';
import { withLockConflict } from '@/common/database/lock-conflict';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { AUTH_ERROR_MESSAGES } from '@/modules/auth/constants/access.constants';
import { UsersService } from '@/modules/users/services/users.service';
import {
  PROFILE_EDITABLE_FIELDS,
  PROFILE_LOG_MESSAGES as LOG,
  PROFILE_MESSAGES,
} from '../constants/profile.constants';
import type { UpdateProfileDto } from '../dto/update-profile.dto';
import { toProfileResponse } from '../mappers/profile.mapper';
import type { ProfileResponse, ProfileUserRecord } from '../types/profile.types';
import {
  findActiveProfileRecord,
  lockActiveProfileUser,
  readPendingEmailChange,
  readUserOAuthProviders,
} from '../utils/profile-queries';

type EditableField = (typeof PROFILE_EDITABLE_FIELDS)[number];

function pickChangedFields(user: ProfileUserRecord, dto: UpdateProfileDto): EditableField[] {
  return PROFILE_EDITABLE_FIELDS.filter((field) => {
    const nextValue = dto[field];

    return nextValue !== undefined && nextValue !== user[field];
  });
}

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly usersService: UsersService,
  ) {}

  async getProfile(userId: number): Promise<ProfileResponse> {
    const user = await findActiveProfileRecord(this.db, userId);

    if (!user) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    return this.assembleProfile(this.db, user);
  }

  async updateProfile(userId: number, dto: UpdateProfileDto): Promise<ProfileResponse> {
    const updatedUser = await withLockConflict(
      () =>
        this.db.transaction(async (tx) => {
          const user = await lockActiveProfileUser(tx, userId, ROW_LOCK_NO_KEY_UPDATE);
          const fields = pickChangedFields(user, dto);

          if (fields.length === 0) {
            return user;
          }

          await this.usersService.updateFields(
            userId,
            Object.fromEntries(fields.map((field) => [field, dto[field]])),
            tx,
          );
          const refreshed = await findActiveProfileRecord(tx, userId);

          if (!refreshed) {
            throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
          }

          return refreshed;
        }),
      PROFILE_MESSAGES.PROFILE_BUSY,
      () => this.logger.warn(`${LOG.USER_BUSY}: user ${userId}`),
    );

    this.logger.log(`${LOG.PROFILE_UPDATED}: user ${userId}`);

    return this.assembleProfile(this.db, updatedUser);
  }

  async assembleProfile(
    executor: Database | Transaction,
    user: ProfileUserRecord,
  ): Promise<ProfileResponse> {
    const [oauthProviders, pendingEmailChange] = await Promise.all([
      readUserOAuthProviders(executor, user.userId),
      readPendingEmailChange(executor, user.userId),
    ]);

    return toProfileResponse(user, oauthProviders, pendingEmailChange);
  }
}
