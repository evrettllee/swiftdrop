import { useState } from 'react';
import { formatOrderNumber } from '@/entities/order';
import { APP_CURRENCY } from '@/shared/config';
import { formatMoney } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import type { ToastContent } from '@/shared/ui/toast';
import { STALE_ACTION_FAILURE } from '../lib/action-failure';
import { toReason } from '../lib/reason';
import { isRefundable, type StaffOrderTarget } from '../model/order-target';
import { useReasonAction } from '../model/useReasonAction';
import { FailureAlert } from './FailureAlert';
import { ReasonField } from './ReasonField';

export type ReasonActionTexts = {
  title: (orderNumber: string) => string;
  reasonLabel?: string;
  reasonHint: string;
  reasonRequired: string;
  refundTitle: (amount: string) => string;
  refundText: string;
  submit: string;
  cancel: string;
};

type ReasonOrderActionDialogProps<T> = {
  target: StaffOrderTarget;
  isOpen: boolean;
  isActionValid?: boolean;
  texts: ReasonActionTexts;
  run: (reason: string) => Promise<T>;
  toastOf: (value: T, orderNumber: string) => Omit<ToastContent, 'key' | 'variant'>;
  onClose: () => void;
  onChanged: () => void;
};

export function ReasonOrderActionDialog<T>({
  target,
  isOpen,
  isActionValid = true,
  texts,
  run,
  toastOf,
  onClose,
  onChanged,
}: ReasonOrderActionDialogProps<T>) {
  const orderNumber = formatOrderNumber(target.orderId);
  const [isReasonMissing, setIsReasonMissing] = useState(false);
  const reasonAction = useReasonAction({
    run: (reasonText) => run(toReason(reasonText) ?? ''),
    toastOf: (value) => toastOf(value, orderNumber),
    toastKey: `order-action-${target.orderId}`,
    onClose,
    onChanged,
  });

  function submit(): void {
    if (toReason(reasonAction.reasonText) === null) {
      setIsReasonMissing(true);

      return;
    }

    void reasonAction.submit();
  }

  function changeReason(text: string): void {
    setIsReasonMissing(false);
    reasonAction.setReasonText(text);
  }

  return (
    <Dialog
      width="large"
      hasDividers
      isOpen={isOpen}
      onClose={onClose}
      title={texts.title(orderNumber)}
      actions={
        <>
          <Button
            variant="danger"
            loading={reasonAction.action.isSubmitting}
            disabled={!isActionValid}
            onClick={submit}
          >
            {texts.submit}
          </Button>
          <Button variant="secondary" disabled={reasonAction.action.isSubmitting} onClick={onClose}>
            {texts.cancel}
          </Button>
        </>
      }
    >
      <ReasonField
        label={texts.reasonLabel}
        value={reasonAction.reasonText}
        hint={texts.reasonHint}
        error={isReasonMissing ? texts.reasonRequired : reasonAction.fieldError}
        isRequired
        onChange={changeReason}
      />
      {isRefundable(target) ? (
        <InlineAlert
          variant="info"
          title={texts.refundTitle(formatMoney(target.price, APP_CURRENCY))}
        >
          {texts.refundText}
        </InlineAlert>
      ) : null}
      <FailureAlert
        failure={!isActionValid ? STALE_ACTION_FAILURE : reasonAction.action.failure}
        isFieldShown
        onRetry={submit}
        onRefresh={reasonAction.refresh}
      />
    </Dialog>
  );
}
