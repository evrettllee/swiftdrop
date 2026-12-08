import { Module } from '@nestjs/common';
import { CouriersModule } from '@/modules/couriers/couriers.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { ClientOrderReviewController } from './controllers/client-order-review.controller';
import { CourierReviewsController } from './controllers/courier-reviews.controller';
import { CourierReviewsService } from './services/courier-reviews.service';
import { ReviewsService } from './services/reviews.service';

@Module({
  imports: [CouriersModule, NotificationsModule],
  controllers: [ClientOrderReviewController, CourierReviewsController],
  providers: [ReviewsService, CourierReviewsService],
  exports: [ReviewsService, CourierReviewsService],
})
export class ReviewsModule {}
