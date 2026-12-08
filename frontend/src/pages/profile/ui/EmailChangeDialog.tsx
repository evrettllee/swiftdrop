import { useId, useState } from 'react';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { SECURITY_TEXTS } from '../config/security';
import { EMAIL_CHANGE_STAGE, type useEmailChangeFlow } from '../model/useEmailChangeFlow';
import { EMAIL_CONFIRM_FAILURE } from '../model/verification-helpers';
import { EmailChangeConfirmBody } from './EmailChangeConfirmBody';
import { EmailChangeStartForm } from './EmailChangeStartForm';
import { ReauthOtpBody } from './ReauthOtpBody';

type EmailChangeDialogProps = {
  currentEmail: string;
  hasPassword: boolean;
  flow: ReturnType<typeof useEmailChangeFlow>;
};

function buildEmailDialogActions(
  formId: string,
  flow: ReturnType<typeof useEmailChangeFlow>,
  isStartBusy: boolean,
) {
  if (flow.stage === EMAIL_CHANGE_STAGE.REAUTH) {
    const isLocked = flow.reauth.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.LOCKED;
    return (
      <>
        <Button
          type="submit"
          form={formId}
          loading={flow.reauth.isConfirming}
          disabled={!flow.reauth.isComplete || isLocked}
        >
          {flow.reauth.isConfirming
            ? SECURITY_TEXTS.REAUTH_CONFIRMING_CODE
            : SECURITY_TEXTS.REAUTH_CONFIRM_CODE}
        </Button>
        <Button
          variant="secondary"
          disabled={flow.reauth.isConfirming}
          onClick={flow.backToEmailForm}
        >
          {SECURITY_TEXTS.REAUTH_CHANGE_TARGET}
        </Button>
      </>
    );
  }
  if (flow.stage === EMAIL_CHANGE_STAGE.CONFIRM_NEW) {
    const isLocked = flow.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.LOCKED;
    return (
      <>
        <Button
          type="submit"
          form={formId}
          loading={flow.isSubmitting}
          disabled={!flow.isComplete || isLocked || flow.isCancelling}
        >
          {flow.isSubmitting
            ? SECURITY_TEXTS.EMAIL_CONFIRMING
            : SECURITY_TEXTS.EMAIL_CONFIRM_BUTTON}
        </Button>
        <Button
          variant="secondary"
          disabled={flow.isSubmitting || flow.isCancelling}
          onClick={flow.closeDialog}
        >
          {SECURITY_TEXTS.CANCEL}
        </Button>
      </>
    );
  }
  return (
    <>
      <Button type="submit" form={formId} loading={isStartBusy}>
        {isStartBusy ? SECURITY_TEXTS.EMAIL_REQUESTING : SECURITY_TEXTS.EMAIL_REQUEST_BUTTON}
      </Button>
      <Button variant="secondary" disabled={isStartBusy} onClick={flow.closeDialog}>
        {SECURITY_TEXTS.CANCEL}
      </Button>
    </>
  );
}

export function EmailChangeDialog({ currentEmail, hasPassword, flow }: EmailChangeDialogProps) {
  const formId = useId();
  const [isFormSubmitting, setIsFormSubmitting] = useState(false);

  return (
    <Dialog
      width="wide"
      isOpen={flow.isOpen}
      onClose={flow.closeDialog}
      title={SECURITY_TEXTS.EMAIL_DIALOG_TITLE}
      actions={buildEmailDialogActions(formId, flow, isFormSubmitting || flow.reauth.isRequesting)}
    >
      {flow.stage === EMAIL_CHANGE_STAGE.FORM ? (
        <EmailChangeStartForm
          formId={formId}
          currentEmail={currentEmail}
          hasPassword={hasPassword}
          onStart={flow.startChange}
          onSubmittingChange={setIsFormSubmitting}
        />
      ) : null}
      {flow.stage === EMAIL_CHANGE_STAGE.REAUTH ? (
        <ReauthOtpBody
          formId={formId}
          intro={SECURITY_TEXTS.REAUTH_EMAIL_CHANGE_INTRO(currentEmail)}
          reauth={flow.reauth}
          onConfirm={() => void flow.confirmOAuthReauthAndStart()}
        />
      ) : null}
      {flow.stage === EMAIL_CHANGE_STAGE.CONFIRM_NEW ? (
        <EmailChangeConfirmBody formId={formId} flow={flow} />
      ) : null}
    </Dialog>
  );
}
