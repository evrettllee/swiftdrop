import { Module } from '@nestjs/common';
import { PaymentsModule } from './payments.module';
import { PaymentReconciliationJob } from './jobs/payment-reconciliation.job';

@Module({
  imports: [PaymentsModule],
  providers: [PaymentReconciliationJob],
})
export class PaymentsScheduleModule {}
