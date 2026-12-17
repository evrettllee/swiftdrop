import { cancelManagerOrder } from '@/shared/staff-api';
import { CANCEL_DONE_TITLES, CANCEL_TEXTS, DONE_TEXTS } from '../config/texts';
import type { StaffOrderTarget } from '../model/order-target';
import { type ReasonActionTexts, ReasonOrderActionDialog } from './ReasonOrderActionDialog';

type CancelOrderDialogProps = {
  target: StaffOrderTarget;
  isOpen: boolean;
  isActionValid?: boolean;
  onClose: () => void;
  onChanged: () => void;
};

const TEXTS: ReasonActionTexts = {
  title: CANCEL_TEXTS.title,
  reasonHint: CANCEL_TEXTS.REASON_HINT,
  reasonRequired: CANCEL_TEXTS.REASON_REQUIRED,
  refundTitle: CANCEL_TEXTS.refundTitle,
  refundText: CANCEL_TEXTS.REFUND_TEXT,
  submit: CANCEL_TEXTS.SUBMIT,
  cancel: CANCEL_TEXTS.KEEP,
};

export function CancelOrderDialog({
  target,
  isOpen,
  isActionValid = true,
  onClose,
  onChanged,
}: CancelOrderDialogProps) {
  return (
    <ReasonOrderActionDialog
      target={target}
      isOpen={isOpen}
      isActionValid={isActionValid}
      texts={TEXTS}
      run={(reason) => cancelManagerOrder(target.orderId, reason)}
      toastOf={({ refund }, orderNumber) => ({
        title: CANCEL_DONE_TITLES[refund],
        text: DONE_TEXTS.order(orderNumber),
      })}
      onClose={onClose}
      onChanged={onChanged}
    />
  );
}
