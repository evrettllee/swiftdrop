import { useEffect, useId, useState } from 'react';
import { PasswordField } from '@/features/password-fields';
import { useForm } from '@/shared/lib/forms';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { SECURITY_TEXTS } from '../config/security';
import { endSessionsPasswordSchema } from '../model/profile-forms';
import type { useEndSessions } from '../model/useEndSessions';
import { EMAIL_CONFIRM_FAILURE } from '../model/verification-helpers';
import { ReauthOtpBody } from './ReauthOtpBody';

type EndSessionsDialogProps = {
  email: string;
  hasPassword: boolean;
  action: ReturnType<typeof useEndSessions>;
};

function PasswordConfirmForm({
  formId,
  onConfirm,
  onSubmittingChange,
}: {
  formId: string;
  onConfirm: (currentPassword: string) => Promise<void>;
  onSubmittingChange: (submitting: boolean) => void;
}) {
  const { formRef, field, formError, isSubmitting, handleSubmit } = useForm({
    initialValues: { currentPassword: '' },
    schema: endSessionsPasswordSchema,
    onSubmit: async (data) => onConfirm(data.currentPassword),
  });

  useEffect(() => {
    onSubmittingChange(isSubmitting);
  }, [isSubmitting, onSubmittingChange]);

  return (
    <form
      id={formId}
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-col gap-4"
    >
      <p className="text-small text-fg-secondary">{SECURITY_TEXTS.SESSIONS_PASSWORD_INTRO}</p>
      <PasswordField
        label={SECURITY_TEXTS.CURRENT_PASSWORD_LABEL}
        autoComplete="current-password"
        {...field('currentPassword')}
      />
      {formError === null ? null : <InlineAlert variant="error">{formError}</InlineAlert>}
    </form>
  );
}

function buildEndSessionsActions(
  formId: string,
  hasPassword: boolean,
  isFormSubmitting: boolean,
  action: ReturnType<typeof useEndSessions>,
) {
  if (hasPassword) {
    return (
      <>
        <Button type="submit" form={formId} variant="danger" loading={isFormSubmitting}>
          {isFormSubmitting
            ? SECURITY_TEXTS.SESSIONS_CONFIRMING
            : SECURITY_TEXTS.SESSIONS_CONFIRM_BUTTON}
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
        variant="danger"
        loading={action.reauth.isConfirming}
        disabled={!action.reauth.isComplete || isLocked}
      >
        {action.reauth.isConfirming
          ? SECURITY_TEXTS.SESSIONS_CONFIRMING
          : SECURITY_TEXTS.SESSIONS_CONFIRM_BUTTON}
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

export function EndSessionsDialog({ email, hasPassword, action }: EndSessionsDialogProps) {
  const formId = useId();
  const [isFormSubmitting, setIsFormSubmitting] = useState(false);

  return (
    <Dialog
      width="default"
      isOpen={action.isOpen}
      onClose={action.closeDialog}
      title={SECURITY_TEXTS.SESSIONS_DIALOG_TITLE}
      actions={buildEndSessionsActions(formId, hasPassword, isFormSubmitting, action)}
    >
      {hasPassword ? (
        <PasswordConfirmForm
          formId={formId}
          onConfirm={action.confirmWithPassword}
          onSubmittingChange={setIsFormSubmitting}
        />
      ) : (
        <ReauthOtpBody
          formId={formId}
          intro={SECURITY_TEXTS.REAUTH_SESSIONS_INTRO(email)}
          reauth={action.reauth}
          onConfirm={() => void action.confirmWithReauthOtp()}
        />
      )}
    </Dialog>
  );
}
