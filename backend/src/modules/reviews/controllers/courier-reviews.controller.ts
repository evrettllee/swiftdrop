import { Controller, Get, Query } from '@nestjs/common';
import { ROLE } from '@/common/enums/role.enum';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { CourierProfilesService } from '@/modules/couriers/services/courier-profiles.service';
import { COURIER_REVIEWS_ROUTES } from '../constants/reviews.constants';
import {
  type ListCourierReviewsDto,
  listCourierReviewsSchema,
} from '../dto/list-courier-reviews.dto';
import { CourierReviewsService } from '../services/courier-reviews.service';
import type { CourierReviewsPage } from '../types/reviews.types';

@Controller(COURIER_REVIEWS_ROUTES.BASE)
@Roles(ROLE.COURIER)
export class CourierReviewsController {
  constructor(
    private readonly profiles: CourierProfilesService,
    private readonly reviews: CourierReviewsService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(listCourierReviewsSchema)) query: ListCourierReviewsDto,
  ): Promise<CourierReviewsPage> {
    return this.reviews.list(await this.profiles.getProfileId(user.userId), query);
  }
}
