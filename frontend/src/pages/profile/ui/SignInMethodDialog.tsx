import { useId } from 'react';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { SECURITY_TEXTS } from '../config/security';
import { SIGN_IN_METHODS_TEXTS } from '../config/sign-in-methods';
import { SIGN_IN_METHOD_ACTION, type useSignInMethodsFlow } from '../model/useSignInMethodsFlow';
import { EMAIL_CONFIRM_FAILURE } from '../model/verification-helpers';
import { ReauthOtpBody } from './ReauthOtpBody';

type SignInMethodDialogProps = {
  email: string;
  flow: ReturnType<typeof useSignInMethodsFlow>;
};

function buildActions(
  formId: string,
  isDisconnect: boolean,
  flow: ReturnType<typeof useSignInMethodsFlow>,
) {
  const variant = isDisconnect ? 'danger' : 'primary';
  const label = isDisconnect
    ? SIGN_IN_METHODS_TEXTS.DISCONNECT_CONFIRM_BUTTON
    : SIGN_IN_METHODS_TEXTS.CONNECT_CONFIRM_BUTTON;
  const busyLabel = isDisconnect
    ? SIGN_IN_METHODS_TEXTS.DISCONNECT_CONFIRMING
    : SIGN_IN_METHODS_TEXTS.CONNECT_CONFIRMING;
  const isLocked = flow.reauth.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.LOCKED;
  const isBusy = flow.reauth.hasSentCode ? flow.reauth.isConfirming : flow.reauth.isRequesting;

  const primaryButton = flow.reauth.hasSentCode ? (
    <Button
      type="submit"
      form={formId}
      variant={variant}
      loading={isBusy}
      disabled={!flow.reauth.isComplete || isLocked}
    >
      {isBusy ? busyLabel : label}
    </Button>
  ) : (
    <Button loading={isBusy} onClick={() => void flow.reauth.sendCode()}>
      {isBusy ? SECURITY_TEXTS.REAUTH_SENDING_CODE : SIGN_IN_METHODS_TEXTS.OTP_SEND_BUTTON}
    </Button>
  );

  return (
    <>
      {primaryButton}
      <Button variant="secondary" disabled={isBusy} onClick={flow.closeDialog}>
        {SECURITY_TEXTS.CANCEL}
      </Button>
    </>
  );
}

export function SignInMethodDialog({ email, flow }: SignInMethodDialogProps) {
  const formId = useId();
  const action = flow.activeAction;
  if (action === null) return null;

  const isDisconnect = action.mode === SIGN_IN_METHOD_ACTION.DISCONNECT;
  const title = isDisconnect
    ? SIGN_IN_METHODS_TEXTS.DISCONNECT_DIALOG_TITLE(action.provider)
    : SIGN_IN_METHODS_TEXTS.CONNECT_DIALOG_TITLE(action.provider);
  const otpIntro = flow.reauth.hasSentCode
    ? SIGN_IN_METHODS_TEXTS.OTP_SENT_INTRO(email)
    : SIGN_IN_METHODS_TEXTS.OTP_SEND_INTRO(email);

  return (
    <Dialog
      width="default"
      isOpen
      onClose={flow.closeDialog}
      title={title}
      actions={buildActions(formId, isDisconnect, flow)}
    >
      <div className="flex flex-col gap-3">
        {isDisconnect ? (
          <p className="text-small text-fg-secondary">
            {SIGN_IN_METHODS_TEXTS.DISCONNECT_DIALOG_DESC(action.provider)}
          </p>
        ) : null}
        <ReauthOtpBody
          formId={formId}
          intro={otpIntro}
          reauth={flow.reauth}
          onConfirm={() => void flow.confirmWithReauthOtp()}
        />
        {flow.actionError === null ? null : (
          <InlineAlert variant="error">{flow.actionError}</InlineAlert>
        )}
      </div>
    </Dialog>
  );
}
