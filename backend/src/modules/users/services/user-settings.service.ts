import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { withLockConflict } from '@/common/database/lock-conflict';
import type { NotificationCategory } from '@/common/enums/notification-category.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { AUTH_ERROR_MESSAGES } from '@/modules/auth/constants/access.constants';
import {
  USER_SETTINGS_DEFAULTS,
  USER_SETTINGS_LOG_MESSAGES as LOG,
  USER_SETTINGS_MESSAGES,
} from '../constants/user-settings.constants';
import type { UpdateUserSettingsDto } from '../dto/update-user-settings.dto';
import {
  toEffectiveUserNotificationPreferences,
  toUserSettingsResponse,
} from '../mappers/user-settings.mapper';
import type {
  ConfigurableCategoriesPatch,
  EffectiveUserNotificationPreferences,
  UserSettingsResponse,
} from '../types/user-settings.types';
import {
  assertRoleConfigurableCategories,
  isCategoryEnabledInPreferences,
  isMandatoryNotificationCategory,
  mergeNotificationCategories,
} from '../utils/user-settings-policy';
import {
  type LockedUserSettingsRow,
  lockActiveUserForSettings,
  lockUserSettingsRow,
  readActiveUserWithSettings,
  readActiveUsersWithSettingsBatch,
  upsertUserSettings,
} from '../utils/user-settings-queries';

function areCategoryMapsEqual(rawStored: unknown, next: ConfigurableCategoriesPatch): boolean {
  if (typeof rawStored !== 'object' || rawStored === null || Array.isArray(rawStored)) {
    return false;
  }

  const storedKeys = Object.keys(rawStored);
  const nextKeys = Object.keys(next);

  return (
    storedKeys.length === nextKeys.length &&
    nextKeys.every((key) => Reflect.get(rawStored, key) === Reflect.get(next, key))
  );
}

function isPersistedStateUnchanged(
  existing: LockedUserSettingsRow | null,
  nextCategories: ConfigurableCategoriesPatch,
  nextSoundEnabled: boolean,
): existing is LockedUserSettingsRow {
  return (
    existing !== null &&
    existing.soundEnabled === nextSoundEnabled &&
    areCategoryMapsEqual(existing.notificationCategories, nextCategories)
  );
}

@Injectable()
export class UserSettingsService {
  private readonly logger = new Logger(UserSettingsService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async getSettings(userId: number): Promise<UserSettingsResponse> {
    const row = await readActiveUserWithSettings(this.db, userId);

    if (!row) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    return toUserSettingsResponse(row.roleName, row);
  }

  async updateSettings(userId: number, dto: UpdateUserSettingsDto): Promise<UserSettingsResponse> {
    const result = await withLockConflict(
      () =>
        this.db.transaction(async (tx) => {
          const user = await lockActiveUserForSettings(tx, userId);
          assertRoleConfigurableCategories(user.roleName, dto.notifications);

          const existing = await lockUserSettingsRow(tx, userId);
          const nextCategories = mergeNotificationCategories(
            existing?.notificationCategories,
            dto.notifications,
          );
          const nextSoundEnabled =
            dto.soundEnabled ?? existing?.soundEnabled ?? USER_SETTINGS_DEFAULTS.SOUND_ENABLED;

          if (isPersistedStateUnchanged(existing, nextCategories, nextSoundEnabled)) {
            return {
              response: toUserSettingsResponse(user.roleName, existing),
              changed: false,
            };
          }

          const saved = await upsertUserSettings(tx, userId, nextCategories, nextSoundEnabled);

          return { response: toUserSettingsResponse(user.roleName, saved), changed: true };
        }),
      USER_SETTINGS_MESSAGES.SETTINGS_BUSY,
      () => this.logger.warn(`${LOG.USER_BUSY}: user ${userId}`),
    );

    if (result.changed) {
      this.logger.log(`${LOG.SETTINGS_UPDATED}: user ${userId}`);
    }

    return result.response;
  }

  async getEffectivePreferences(
    userId: number,
    executor: Database | Transaction = this.db,
  ): Promise<EffectiveUserNotificationPreferences | null> {
    const row = await readActiveUserWithSettings(executor, userId);

    if (!row) {
      return null;
    }

    return toEffectiveUserNotificationPreferences(row.userId, row.roleName, row);
  }

  async getEffectivePreferencesForUsers(
    userIds: readonly number[],
    executor: Database | Transaction = this.db,
  ): Promise<Map<number, EffectiveUserNotificationPreferences>> {
    const uniqueIds = [...new Set(userIds)];
    const rows = await readActiveUsersWithSettingsBatch(executor, uniqueIds);
    const result = new Map<number, EffectiveUserNotificationPreferences>();

    for (const row of rows) {
      result.set(row.userId, toEffectiveUserNotificationPreferences(row.userId, row.roleName, row));
    }

    return result;
  }

  isMandatoryCategory(category: NotificationCategory): boolean {
    return isMandatoryNotificationCategory(category);
  }

  async isNotificationCategoryEnabled(
    userId: number,
    category: NotificationCategory,
    executor: Database | Transaction = this.db,
  ): Promise<boolean> {
    if (isMandatoryNotificationCategory(category)) {
      return true;
    }

    const row = await readActiveUserWithSettings(executor, userId);

    if (!row) {
      return false;
    }

    return isCategoryEnabledInPreferences(row.roleName, row.notificationCategories, category);
  }

  async isSoundEnabled(
    userId: number,
    executor: Database | Transaction = this.db,
  ): Promise<boolean> {
    const row = await readActiveUserWithSettings(executor, userId);

    if (!row) {
      return false;
    }

    return row.soundEnabled ?? USER_SETTINGS_DEFAULTS.SOUND_ENABLED;
  }
}
