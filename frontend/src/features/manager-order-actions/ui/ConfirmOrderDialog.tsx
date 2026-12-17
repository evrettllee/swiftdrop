import { formatOrderNumber } from '@/entities/order';
import { confirmManagerOrder } from '@/shared/staff-api';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { showToast } from '@/shared/ui/toast';
import { CONFIRM_TEXTS, DONE_TEXTS } from '../config/texts';
import { FAILURE_KIND, STALE_ACTION_FAILURE } from '../lib/action-failure';
import type { StaffOrderTarget } from '../model/order-target';
import { useActionSubmit } from '../model/useActionSubmit';
import { FailureAlert } from './FailureAlert';

type ConfirmOrderDialogProps = {
  target: StaffOrderTarget;
  isOpen: boolean;
  isActionValid?: boolean;
  onClose: () => void;
  onChanged: () => void;
};

export function ConfirmOrderDialog({
  target,
  isOpen,
  isActionValid = true,
  onClose,
  onChanged,
}: ConfirmOrderDialogProps) {
  const orderNumber = formatOrderNumber(target.orderId);
  const action = useActionSubmit();

  async function submit(): Promise<void> {
    const result = await action.submit(() => confirmManagerOrder(target.orderId));

    if (result.ok) {
      showToast({
        key: `order-action-${target.orderId}`,
        variant: 'success',
        title: DONE_TEXTS.CONFIRMED,
        text: DONE_TEXTS.confirmed(orderNumber),
      });
      onClose();
      onChanged();
    } else if (
      result.failure?.kind === FAILURE_KIND.CONFLICT ||
      result.failure?.kind === FAILURE_KIND.STALE
    ) {
      onChanged();
    }
  }

  function refresh(): void {
    onClose();
    onChanged();
  }

  return (
    <Dialog
      width="large"
      hasDividers
      isOpen={isOpen}
      onClose={onClose}
      title={CONFIRM_TEXTS.title(orderNumber)}
      actions={
        <>
          <Button
            loading={action.isSubmitting}
            disabled={!isActionValid}
            onClick={() => void submit()}
          >
            {CONFIRM_TEXTS.SUBMIT}
          </Button>
          <Button variant="secondary" disabled={action.isSubmitting} onClick={onClose}>
            {CONFIRM_TEXTS.CANCEL}
          </Button>
        </>
      }
    >
      <p className="text-fg">{CONFIRM_TEXTS.DESCRIPTION}</p>
      <FailureAlert
        failure={!isActionValid ? STALE_ACTION_FAILURE : action.failure}
        isFieldShown={false}
        onRetry={() => void submit()}
        onRefresh={refresh}
      />
    </Dialog>
  );
}
