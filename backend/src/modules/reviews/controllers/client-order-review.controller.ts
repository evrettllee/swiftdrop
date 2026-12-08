import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ROLE } from '@/common/enums/role.enum';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { type OrderIdParamDto, orderIdParamSchema } from '@/modules/orders/dto/order-id-param.dto';
import { CLIENT_ORDER_REVIEW_ROUTES } from '../constants/reviews.constants';
import { type CreateReviewDto, createReviewSchema } from '../dto/create-review.dto';
import { ReviewsService } from '../services/reviews.service';
import type { OrderReviewItem } from '../types/reviews.types';

@Controller(CLIENT_ORDER_REVIEW_ROUTES.BASE)
@Roles(ROLE.CLIENT)
export class ClientOrderReviewController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post(CLIENT_ORDER_REVIEW_ROUTES.CREATE)
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
    @Body(new ZodValidationPipe(createReviewSchema)) dto: CreateReviewDto,
  ): Promise<OrderReviewItem> {
    return this.reviews.submit(user.userId, params.orderId, dto);
  }

  @Patch(CLIENT_ORDER_REVIEW_ROUTES.BY_ORDER)
  update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
    @Body(new ZodValidationPipe(createReviewSchema)) dto: CreateReviewDto,
  ): Promise<OrderReviewItem> {
    return this.reviews.update(user.userId, params.orderId, dto);
  }

  @Delete(CLIENT_ORDER_REVIEW_ROUTES.BY_ORDER)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
  ): Promise<void> {
    return this.reviews.remove(user.userId, params.orderId);
  }
}
