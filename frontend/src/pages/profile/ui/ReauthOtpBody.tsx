import { useId } from 'react';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { NumericCodeField } from '@/shared/ui/numeric-code';
import { EMAIL_OTP_LENGTH, EMAIL_VERIFICATION_TEXTS } from '../config/verification';
import { EMAIL_CONFIRM_FAILURE } from '../model/verification-helpers';
import type { useReauthFlow } from '../model/useReauthFlow';
import { EmailVerificationResendRow } from './EmailVerificationResendRow';

type ReauthOtpBodyProps = {
  formId: string;
  intro: string;
  reauth: ReturnType<typeof useReauthFlow>;
  onConfirm: () => void;
};

export function ReauthOtpBody({ formId, intro, reauth, onConfirm }: ReauthOtpBodyProps) {
  const hintId = useId();
  const isLocked = reauth.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.LOCKED;
  const isFieldFailure =
    reauth.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.WRONG_CODE ||
    reauth.confirmFailure?.kind === EMAIL_CONFIRM_FAILURE.EXPIRED;
  const fieldError = isFieldFailure ? (reauth.confirmFailure?.message ?? null) : null;
  const alertFailure =
    reauth.confirmFailure !== null && !isFieldFailure ? reauth.confirmFailure : null;

  return (
    <>
      <p id={hintId} className="text-small text-fg-secondary">
        {intro}
      </p>
      {reauth.hasSentCode ? (
        <>
          <form
            id={formId}
            noValidate
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            <NumericCodeField
              length={EMAIL_OTP_LENGTH}
              size="compact"
              label={EMAIL_VERIFICATION_TEXTS.CODE_LABEL}
              code={reauth.code}
              error={fieldError}
              isWrong={reauth.isWrong}
              isPending={reauth.isConfirming}
              hintId={hintId}
              inputRef={reauth.inputRef}
              onChange={reauth.changeCode}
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
          <EmailVerificationResendRow
            cooldownSeconds={reauth.cooldownSeconds}
            isResending={reauth.isResending}
            isDisabled={reauth.isConfirming}
            onResend={() => void reauth.resendCode()}
          />
        </>
      ) : null}
      {reauth.requestError === null ? null : (
        <InlineAlert variant="error">{reauth.requestError}</InlineAlert>
      )}
    </>
  );
}
