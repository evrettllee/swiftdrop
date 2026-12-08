import { type Ref, useId } from 'react';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { NumericCodeField } from '@/shared/ui/numeric-code';
import { EMAIL_OTP_LENGTH, EMAIL_VERIFICATION_TEXTS } from '../config/verification';
import { type ConfirmFailure, EMAIL_CONFIRM_FAILURE } from '../model/verification-helpers';
import { EmailVerificationResendRow } from './EmailVerificationResendRow';

type EmailVerificationDialogProps = {
  email: string;
  isOpen: boolean;
  code: string;
  isComplete: boolean;
  confirmFailure: ConfirmFailure | null;
  isWrong: boolean;
  resendError: string | null;
  isSubmitting: boolean;
  isResending: boolean;
  cooldownSeconds: number;
  inputRef: Ref<HTMLInputElement>;
  onClose: () => void;
  onChangeCode: (next: string) => void;
  onSubmit: () => void;
  onResend: () => void;
};

export function EmailVerificationDialog(props: EmailVerificationDialogProps) {
  const hintId = useId();
  const formId = useId();
  const isLocked = props.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.LOCKED;
  const isFieldFailure =
    props.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.WRONG_CODE ||
    props.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.EXPIRED;
  const fieldError = isFieldFailure ? (props.confirmFailure?.message ?? null) : null;
  const alertFailure =
    props.confirmFailure !== null && !isFieldFailure ? props.confirmFailure : null;

  const actions = (
    <>
      <Button
        type="submit"
        form={formId}
        loading={props.isSubmitting}
        disabled={!props.isComplete || isLocked}
      >
        {props.isSubmitting ? EMAIL_VERIFICATION_TEXTS.SUBMITTING : EMAIL_VERIFICATION_TEXTS.SUBMIT}
      </Button>
      <Button type="button" variant="secondary" onClick={props.onClose}>
        {EMAIL_VERIFICATION_TEXTS.CANCEL}
      </Button>
    </>
  );

  return (
    <Dialog
      width="wide"
      isOpen={props.isOpen}
      onClose={props.onClose}
      title={EMAIL_VERIFICATION_TEXTS.DIALOG_TITLE}
      actions={actions}
    >
      <p id={hintId} className="text-small text-fg-secondary">
        {EMAIL_VERIFICATION_TEXTS.dialogIntro(props.email)}
      </p>
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit();
        }}
      >
        <NumericCodeField
          length={EMAIL_OTP_LENGTH}
          size="compact"
          label={EMAIL_VERIFICATION_TEXTS.CODE_LABEL}
          code={props.code}
          error={fieldError}
          isWrong={props.isWrong}
          isPending={props.isSubmitting}
          hintId={hintId}
          inputRef={props.inputRef}
          onChange={props.onChangeCode}
        />
        <p className="text-small text-fg-secondary">{EMAIL_VERIFICATION_TEXTS.CODE_HINT}</p>
      </form>
      {alertFailure === null ? null : (
        <InlineAlert
          variant={isLocked ? 'warning' : 'error'}
          title={isLocked ? EMAIL_VERIFICATION_TEXTS.LOCKED_WARNING_TITLE : undefined}
        >
          {alertFailure.message}
        </InlineAlert>
      )}
      {props.resendError === null ? null : (
        <InlineAlert variant="error">{props.resendError}</InlineAlert>
      )}
      <EmailVerificationResendRow
        cooldownSeconds={props.cooldownSeconds}
        isResending={props.isResending}
        isDisabled={props.isSubmitting}
        onResend={props.onResend}
      />
    </Dialog>
  );
}
