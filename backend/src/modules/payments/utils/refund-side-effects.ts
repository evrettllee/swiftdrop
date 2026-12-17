import type { Logger } from '@nestjs/common';
import { SERVICE_FAILURE_CODE } from '@/common/constants/service-failure-codes.constants';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import type { PersistRefundResult } from './refund-persistence';

export function recordRefundSideEffects(
  logger: Logger,
  failures: ServiceFailuresService,
  paymentId: number,
  result: PersistRefundResult,
): void {
  if (result.failureSummary) {
    logger.warn(`Terminal refund failure on payment ${paymentId}: ${result.failureCode}`);
    void failures.record(
      SERVICE_NAME.STRIPE,
      SERVICE_FAILURE_CODE.stripe.REFUND_FAILED,
      result.failureSummary,
    );
  }

  if (result.discrepancySummary) {
    logger.warn(`Post-pickup external refund on payment ${paymentId}`);
    void failures.record(
      SERVICE_NAME.STRIPE,
      SERVICE_FAILURE_CODE.stripe.REFUND_DISCREPANCY,
      result.discrepancySummary,
    );
  }
}
