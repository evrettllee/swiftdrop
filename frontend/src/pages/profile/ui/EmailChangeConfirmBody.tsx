import { useId } from 'react';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { NumericCodeField } from '@/shared/ui/numeric-code';
import { SECURITY_TEXTS } from '../config/security';
import { PROFILE_TEXTS } from '../config/texts';
import { EMAIL_OTP_LENGTH, EMAIL_VERIFICATION_TEXTS } from '../config/verification';
import type { useEmailChangeFlow } from '../model/useEmailChangeFlow';
import { EMAIL_CONFIRM_FAILURE } from '../model/verification-helpers';
import { EmailVerificationResendRow } from './EmailVerificationResendRow';

type EmailChangeConfirmBodyProps = {
  formId: string;
  flow: ReturnType<typeof useEmailChangeFlow>;
};

export function EmailChangeConfirmBody({ formId, flow }: EmailChangeConfirmBodyProps) {
  const hintId = useId();
  const isLocked = flow.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.LOCKED;
  const isFieldFailure =
    flow.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.WRONG_CODE ||
    flow.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.EXPIRED;
  const fieldError = isFieldFailure ? (flow.confirmFailure?.message ?? null) : null;
  const alertFailure = flow.confirmFailure !== null && !isFieldFailure ? flow.confirmFailure : null;

  return (
    <>
      <p id={hintId} className="text-small text-fg-secondary">
        {SECURITY_TEXTS.emailConfirmIntro(flow.targetEmail)}
      </p>
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void flow.submitNewEmailOtp();
        }}
      >
        <NumericCodeField
          length={EMAIL_OTP_LENGTH}
          size="compact"
          label={EMAIL_VERIFICATION_TEXTS.CODE_LABEL}
          code={flow.code}
          error={fieldError}
          isWrong={flow.isWrong}
          isPending={flow.isSubmitting}
          hintId={hintId}
          inputRef={flow.inputRef}
          onChange={flow.changeCode}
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
      {flow.actionError === null ? null : (
        <InlineAlert variant="error">{flow.actionError}</InlineAlert>
      )}
      <EmailVerificationResendRow
        cooldownSeconds={flow.cooldownSeconds}
        isResending={flow.isResending}
        isDisabled={flow.isSubmitting || flow.isCancelling}
        onResend={() => void flow.resendNewEmailOtp()}
      />
      <div>
        <Button
          variant="text"
          loading={flow.isCancelling}
          disabled={flow.isSubmitting}
          onClick={() => void flow.cancelPending()}
        >
          {flow.isCancelling
            ? PROFILE_TEXTS.PENDING_EMAIL_CANCELLING
            : PROFILE_TEXTS.PENDING_EMAIL_CANCEL}
        </Button>
      </div>
    </>
  );
}
