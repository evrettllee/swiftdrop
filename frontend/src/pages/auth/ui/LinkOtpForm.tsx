import { type RefObject, useEffect, useId } from 'react';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { NumericCodeField } from '@/shared/ui/numeric-code';
import { AUTH_LINK_TEXTS, OTP_CODE_LENGTH } from '../config/auth-link-texts';

type LinkOtpFormProps = {
  actionError: string | null;
  hasSentOtp: boolean;
  otpCode: string;
  cooldown: number;
  isSubmitting: boolean;
  isCancelling: boolean;
  otpRef: RefObject<HTMLInputElement | null>;
  onCodeChange: (code: string) => void;
  onRequestOtp: () => void;
  onSubmitOtp: () => void;
  onCancel: () => void;
};

function OtpActionButtons({
  hasSentOtp,
  canSubmit,
  cooldown,
  isSubmitting,
  isCancelling,
  onRequestOtp,
  onCancel,
}: {
  hasSentOtp: boolean;
  canSubmit: boolean;
  cooldown: number;
  isSubmitting: boolean;
  isCancelling: boolean;
  onRequestOtp: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      {hasSentOtp ? (
        <>
          <Button
            type="submit"
            fullWidth
            loading={isSubmitting}
            disabled={!canSubmit || isCancelling}
          >
            {isSubmitting ? AUTH_LINK_TEXTS.SUBMITTING_CONNECT : AUTH_LINK_TEXTS.SUBMIT_CONNECT}
          </Button>
          <Button
            type="button"
            variant="secondary"
            fullWidth
            disabled={isSubmitting || cooldown > 0 || isCancelling}
            onClick={onRequestOtp}
          >
            {cooldown > 0 ? AUTH_LINK_TEXTS.OTP_RESEND_WAIT(cooldown) : AUTH_LINK_TEXTS.OTP_RESEND}
          </Button>
        </>
      ) : (
        <Button
          type="button"
          fullWidth
          loading={isSubmitting}
          disabled={isCancelling}
          onClick={onRequestOtp}
        >
          {isSubmitting ? AUTH_LINK_TEXTS.OTP_SENDING : AUTH_LINK_TEXTS.OTP_SEND}
        </Button>
      )}
      <Button
        type="button"
        variant="secondary"
        fullWidth
        loading={isCancelling}
        disabled={isSubmitting}
        onClick={onCancel}
      >
        {isCancelling ? AUTH_LINK_TEXTS.CANCELLING : AUTH_LINK_TEXTS.RETURN_TO_LOGIN}
      </Button>
    </>
  );
}

export function LinkOtpForm({
  actionError,
  hasSentOtp,
  otpCode,
  cooldown,
  isSubmitting,
  isCancelling,
  otpRef,
  onCodeChange,
  onRequestOtp,
  onSubmitOtp,
  onCancel,
}: LinkOtpFormProps) {
  const hintId = useId();
  const canSubmit = otpCode.length === OTP_CODE_LENGTH;

  useEffect(() => {
    if (hasSentOtp) {
      otpRef.current?.focus();
    }
  }, [hasSentOtp, otpRef]);

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (hasSentOtp) onSubmitOtp();
      }}
    >
      <p id={hintId} className="text-small text-fg-secondary">
        {hasSentOtp ? AUTH_LINK_TEXTS.OTP_SENT_DESCRIPTION : AUTH_LINK_TEXTS.OTP_DESCRIPTION}
      </p>
      {hasSentOtp ? (
        <>
          <NumericCodeField
            length={OTP_CODE_LENGTH}
            size="compact"
            label={AUTH_LINK_TEXTS.OTP_CODE_LABEL}
            code={otpCode}
            error={null}
            isWrong={actionError !== null}
            isPending={isSubmitting}
            hintId={hintId}
            inputRef={otpRef}
            onChange={onCodeChange}
          />
          <p className="text-small text-fg-secondary">{AUTH_LINK_TEXTS.OTP_CODE_HINT}</p>
        </>
      ) : null}
      {actionError === null ? null : <InlineAlert variant="error">{actionError}</InlineAlert>}
      <OtpActionButtons
        hasSentOtp={hasSentOtp}
        canSubmit={canSubmit}
        cooldown={cooldown}
        isSubmitting={isSubmitting}
        isCancelling={isCancelling}
        onRequestOtp={onRequestOtp}
        onCancel={onCancel}
      />
    </form>
  );
}
