import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ROLE_NAMES } from '@/common/enums/role.enum';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { NOTIFICATIONS_ROUTES } from '../constants/notifications.constants';
import {
  listNotificationsSchema,
  markSelectedNotificationsReadSchema,
  notificationIdParamSchema,
  type ListNotificationsDto,
  type MarkSelectedNotificationsReadDto,
  type NotificationIdParamDto,
} from '../dto/notifications.dto';
import { NotificationsService } from '../services/notifications.service';
import type {
  MarkAllNotificationsReadResponse,
  MarkSelectedNotificationsReadResponse,
  NotificationItem,
  NotificationsPage,
  UnreadNotificationsCountResponse,
} from '../types/notifications.types';

@Controller(NOTIFICATIONS_ROUTES.BASE)
@Roles(...ROLE_NAMES)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(listNotificationsSchema)) query: ListNotificationsDto,
  ): Promise<NotificationsPage> {
    return this.notificationsService.list(user.userId, query, user.role);
  }

  @Get(NOTIFICATIONS_ROUTES.UNREAD_COUNT)
  async unreadCount(@CurrentUser() user: AuthUser): Promise<UnreadNotificationsCountResponse> {
    return { unreadCount: await this.notificationsService.unreadCount(user.userId, user.role) };
  }

  @Patch(NOTIFICATIONS_ROUTES.MARK_ALL_READ)
  markAllRead(@CurrentUser() user: AuthUser): Promise<MarkAllNotificationsReadResponse> {
    return this.notificationsService.markAllRead(user.userId, user.role);
  }

  @Patch(NOTIFICATIONS_ROUTES.MARK_SELECTED_READ)
  markSelectedRead(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(markSelectedNotificationsReadSchema))
    body: MarkSelectedNotificationsReadDto,
  ): Promise<MarkSelectedNotificationsReadResponse> {
    return this.notificationsService.markSelectedRead(user.userId, body);
  }

  @Patch(NOTIFICATIONS_ROUTES.MARK_READ)
  markRead(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(notificationIdParamSchema)) params: NotificationIdParamDto,
  ): Promise<NotificationItem> {
    return this.notificationsService.markRead(user.userId, params.notificationId);
  }
}
