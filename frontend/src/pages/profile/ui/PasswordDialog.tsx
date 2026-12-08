import { useId, useState } from 'react';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { SECURITY_TEXTS } from '../config/security';
import { PASSWORD_DIALOG_STAGE, type usePasswordAction } from '../model/usePasswordAction';
import { EMAIL_CONFIRM_FAILURE } from '../model/verification-helpers';
import { ChangePasswordForm, InitialPasswordForm } from './PasswordUpdateForm';
import { ReauthOtpBody } from './ReauthOtpBody';

type PasswordDialogProps = {
  email: string;
  hasPassword: boolean;
  action: ReturnType<typeof usePasswordAction>;
};

function buildPasswordActions(
  formId: string,
  hasPassword: boolean,
  isReauthStage: boolean,
  isFormSubmitting: boolean,
  action: ReturnType<typeof usePasswordAction>,
) {
  if (!isReauthStage) {
    return (
      <>
        <Button type="submit" form={formId} loading={isFormSubmitting}>
          {isFormSubmitting
            ? SECURITY_TEXTS.PASSWORD_SUBMITTING
            : hasPassword
              ? SECURITY_TEXTS.PASSWORD_SUBMIT_CHANGE
              : SECURITY_TEXTS.PASSWORD_SUBMIT_CREATE}
        </Button>
        <Button variant="secondary" disabled={isFormSubmitting} onClick={action.closeDialog}>
          {SECURITY_TEXTS.CANCEL}
        </Button>
      </>
    );
  }
  const isLocked = action.reauth.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.LOCKED;
  return action.reauth.hasSentCode ? (
    <>
      <Button
        type="submit"
        form={formId}
        loading={action.reauth.isConfirming}
        disabled={!action.reauth.isComplete || isLocked}
      >
        {action.reauth.isConfirming
          ? SECURITY_TEXTS.REAUTH_CONFIRMING_CODE
          : SECURITY_TEXTS.REAUTH_CONFIRM_CODE}
      </Button>
      <Button
        variant="secondary"
        disabled={action.reauth.isConfirming}
        onClick={action.closeDialog}
      >
        {SECURITY_TEXTS.CANCEL}
      </Button>
    </>
  ) : (
    <>
      <Button loading={action.reauth.isRequesting} onClick={() => void action.reauth.sendCode()}>
        {action.reauth.isRequesting
          ? SECURITY_TEXTS.REAUTH_SENDING_CODE
          : SECURITY_TEXTS.REAUTH_SEND_CODE}
      </Button>
      <Button
        variant="secondary"
        disabled={action.reauth.isRequesting}
        onClick={action.closeDialog}
      >
        {SECURITY_TEXTS.CANCEL}
      </Button>
    </>
  );
}

export function PasswordDialog({ email, hasPassword, action }: PasswordDialogProps) {
  const formId = useId();
  const [isFormSubmitting, setIsFormSubmitting] = useState(false);
  const isReauthStage = !hasPassword && action.stage === PASSWORD_DIALOG_STAGE.REAUTH;
  const title = hasPassword
    ? SECURITY_TEXTS.PASSWORD_CHANGE_DIALOG_TITLE
    : SECURITY_TEXTS.PASSWORD_CREATE_DIALOG_TITLE;

  return (
    <Dialog
      width="wide"
      isOpen={action.isOpen}
      onClose={action.closeDialog}
      title={title}
      actions={buildPasswordActions(formId, hasPassword, isReauthStage, isFormSubmitting, action)}
    >
      {isReauthStage ? (
        <ReauthOtpBody
          formId={formId}
          intro={SECURITY_TEXTS.REAUTH_PASSWORD_INTRO(email)}
          reauth={action.reauth}
          onConfirm={() => void action.confirmReauthOtp()}
        />
      ) : hasPassword ? (
        <ChangePasswordForm
          formId={formId}
          onSubmit={action.submitChange}
          onSubmittingChange={setIsFormSubmitting}
        />
      ) : (
        <InitialPasswordForm
          formId={formId}
          onSubmit={action.submitInitial}
          onSubmittingChange={setIsFormSubmitting}
        />
      )}
    </Dialog>
  );
}
