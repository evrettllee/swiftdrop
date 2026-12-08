import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { courierProfiles, roles, userAvatars, users } from '@/database/schema';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import { MANAGER_COURIER_NOT_FOUND_MESSAGE } from '../constants/manager-couriers-map.constants';

@Injectable()
export class ManagerCourierAvatarService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly userAvatars: UserAvatarsService,
  ) {}

  async getAvatarStream(courierProfileId: number): Promise<PrivateImageStream> {
    const [row] = await this.db
      .select({ objectKey: userAvatars.objectKey })
      .from(courierProfiles)
      .innerJoin(users, eq(users.userId, courierProfiles.userId))
      .innerJoin(roles, eq(roles.roleId, users.roleId))
      .innerJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .where(
        and(
          eq(courierProfiles.courierProfileId, courierProfileId),
          eq(roles.name, ROLE.COURIER),
          eq(users.isBlocked, false),
          isNull(users.deletedAt),
        ),
      )
      .limit(SINGLE_ROW_LIMIT);

    if (!row) {
      throw new NotFoundException(MANAGER_COURIER_NOT_FOUND_MESSAGE);
    }

    return this.userAvatars.streamByObjectKey(row.objectKey);
  }
}
