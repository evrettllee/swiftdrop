import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ROLE } from '@/common/enums/role.enum';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { type OrderIdParamDto, orderIdParamSchema } from '@/modules/orders/dto/order-id-param.dto';
import { MANAGER_MODERATION_ROUTES } from '../constants/manager-moderation.constants';
import { MANAGER_ORDERS_ROUTES } from '../constants/manager-orders.constants';
import { type RejectOrderDto, rejectOrderSchema } from '../dto/manager-moderation.dto';
import { ManagerOrderModerationService } from '../services/manager-order-moderation.service';
import type { ConfirmedOrder, RejectedOrder } from '../types/manager-moderation.types';

@Controller(MANAGER_ORDERS_ROUTES.BASE)
@Roles(ROLE.MANAGER)
export class ManagerOrderModerationController {
  constructor(private readonly moderation: ManagerOrderModerationService) {}

  @Post(MANAGER_MODERATION_ROUTES.CONFIRM)
  @HttpCode(HttpStatus.OK)
  confirm(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
  ): Promise<ConfirmedOrder> {
    return this.moderation.confirm({ managerUserId: user.userId, orderId: params.orderId });
  }

  @Post(MANAGER_MODERATION_ROUTES.REJECT)
  @HttpCode(HttpStatus.OK)
  reject(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
    @Body(new ZodValidationPipe(rejectOrderSchema)) body: RejectOrderDto,
  ): Promise<RejectedOrder> {
    return this.moderation.reject({
      managerUserId: user.userId,
      orderId: params.orderId,
      reason: body.reason,
    });
  }
}
