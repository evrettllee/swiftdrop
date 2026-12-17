import { rejectManagerOrder } from '@/shared/staff-api';
import { DONE_TEXTS, REJECT_DONE_TITLES, REJECT_TEXTS } from '../config/texts';
import type { StaffOrderTarget } from '../model/order-target';
import { type ReasonActionTexts, ReasonOrderActionDialog } from './ReasonOrderActionDialog';

type RejectOrderDialogProps = {
  target: StaffOrderTarget;
  isOpen: boolean;
  isActionValid?: boolean;
  onClose: () => void;
  onChanged: () => void;
};

const TEXTS: ReasonActionTexts = {
  title: REJECT_TEXTS.title,
  reasonLabel: REJECT_TEXTS.REASON_LABEL,
  reasonHint: REJECT_TEXTS.REASON_HINT,
  reasonRequired: REJECT_TEXTS.REASON_REQUIRED,
  refundTitle: REJECT_TEXTS.refundTitle,
  refundText: REJECT_TEXTS.REFUND_TEXT,
  submit: REJECT_TEXTS.SUBMIT,
  cancel: REJECT_TEXTS.CANCEL,
};

export function RejectOrderDialog({
  target,
  isOpen,
  isActionValid = true,
  onClose,
  onChanged,
}: RejectOrderDialogProps) {
  return (
    <ReasonOrderActionDialog
      target={target}
      isOpen={isOpen}
      isActionValid={isActionValid}
      texts={TEXTS}
      run={(reason) => rejectManagerOrder(target.orderId, reason)}
      toastOf={({ refund }, orderNumber) => ({
        title: REJECT_DONE_TITLES[refund],
        text: DONE_TEXTS.order(orderNumber),
      })}
      onClose={onClose}
      onChanged={onChanged}
    />
  );
}
