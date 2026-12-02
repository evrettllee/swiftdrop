import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { LOGOUT_CONFIRM_TEXTS } from '../config/texts';
import { useLogoutConfirmStore } from '../model/logout-confirm-store';

export function LogoutConfirmDialog() {
  const isOpen = useLogoutConfirmStore((state) => state.isOpen);
  const isPending = useLogoutConfirmStore((state) => state.isPending);
  const error = useLogoutConfirmStore((state) => state.error);
  const close = useLogoutConfirmStore((state) => state.close);
  const confirm = useLogoutConfirmStore((state) => state.confirm);

  const actions = (
    <>
      <Button variant="danger" loading={isPending} onClick={() => void confirm()}>
        {isPending ? LOGOUT_CONFIRM_TEXTS.CONFIRMING : LOGOUT_CONFIRM_TEXTS.CONFIRM}
      </Button>
      <Button variant="secondary" disabled={isPending} onClick={close}>
        {LOGOUT_CONFIRM_TEXTS.CANCEL}
      </Button>
    </>
  );

  return (
    <Dialog
      width="default"
      isOpen={isOpen}
      onClose={close}
      title={LOGOUT_CONFIRM_TEXTS.TITLE}
      actions={actions}
    >
      {error === null ? null : <InlineAlert variant="error">{error}</InlineAlert>}
    </Dialog>
  );
}
