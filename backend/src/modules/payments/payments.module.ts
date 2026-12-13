import { Module } from '@nestjs/common';
import { NbrbModule } from '@/integrations/nbrb/nbrb.module';
import { StripeModule } from '@/integrations/stripe/stripe.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { PaymentAttemptsService } from './services/payment-attempts.service';
import { PaymentCancellationService } from './services/payment-cancellation.service';
import { PaymentReconciliationService } from './services/payment-reconciliation.service';
import { PaymentRefundSyncService } from './services/payment-refund-sync.service';
import { PaymentRefundTrackingService } from './services/payment-refund-tracking.service';
import { PaymentRefundWebhookService } from './services/payment-refund-webhook.service';
import { PaymentRefundService } from './services/payment-refund.service';
import { PaymentSettlementService } from './services/payment-settlement.service';
import { PaymentWebhookService } from './services/payment-webhook.service';
import { PaymentsController } from './controllers/payments.controller';
import { PaymentsService } from './services/payments.service';
import { TrackingModule } from '@/modules/tracking/tracking.module';

@Module({
  imports: [StripeModule, NbrbModule, TrackingModule, NotificationsModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    PaymentAttemptsService,
    PaymentRefundTrackingService,
    PaymentRefundSyncService,
    PaymentRefundService,
    PaymentRefundWebhookService,
    PaymentSettlementService,
    PaymentWebhookService,
    PaymentCancellationService,
    PaymentReconciliationService,
  ],
  exports: [PaymentCancellationService, PaymentReconciliationService],
})
export class PaymentsModule {}
