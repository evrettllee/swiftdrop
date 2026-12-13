import { NestFactory } from '@nestjs/core';
import { PaymentsReconcileModule } from '../payments-reconcile.module';
import { PaymentReconciliationService } from '../services/payment-reconciliation.service';
import { runPaymentReconciliation } from '../utils/reconciliation-runner';

async function main() {
  const app = await NestFactory.createApplicationContext(PaymentsReconcileModule);

  try {
    process.exitCode = await runPaymentReconciliation(app.get(PaymentReconciliationService));
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
