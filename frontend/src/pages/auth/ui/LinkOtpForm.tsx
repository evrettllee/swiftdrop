import { type RefObject, useEffect, useId } from 'react';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { NumericCodeField } from '@/shared/ui/numeric-code';
import type { OAuthProvider } from '../api/oauth-link-api';
import { AUTH_LINK_TEXTS, OTP_CODE_LENGTH } from '../config/auth-link-texts';

type LinkOtpFormProps = {
  provider: OAuthProvider;
  maskedEmail: string;
  otpSent: boolean;
  otpDeliveryFailed: boolean;
  actionError: string | null;
  otpCode: string;
  cooldown: number;
  isSubmitting: boolean;
  isResending: boolean;
  isCancelling: boolean;
  otpRef: RefObject<HTMLInputElement | null>;
  onCodeChange: (code: string) => void;
  onRequestOtp: () => void;
  onSubmitOtp: () => void;
  onCancel: () => void;
};

function resolveAlert(
  actionError: string | null,
  otpSent: boolean,
  otpDeliveryFailed: boolean,
): { variant: 'error' | 'warning'; message: string } | null {
  if (actionError !== null) return { variant: 'error', message: actionError };
  if (otpSent) return null;
  return otpDeliveryFailed
    ? { variant: 'error', message: AUTH_LINK_TEXTS.OTP_DELIVERY_FAILED }
    : { variant: 'warning', message: AUTH_LINK_TEXTS.OTP_NOT_SENT };
}

function OtpActionButtons(props: {
  otpSent: boolean;
  canSubmit: boolean;
  cooldown: number;
  isSubmitting: boolean;
  isResending: boolean;
  isCancelling: boolean;
  onRequestOtp: () => void;
  onCancel: () => void;
}) {
  const isConfirming = props.isSubmitting && !props.isResending;
  const resendLabel =
    props.cooldown > 0
      ? AUTH_LINK_TEXTS.OTP_RESEND_WAIT(props.cooldown)
      : props.isResending
        ? AUTH_LINK_TEXTS.OTP_SENDING
        : props.otpSent
          ? AUTH_LINK_TEXTS.OTP_RESEND
          : AUTH_LINK_TEXTS.OTP_SEND;
  return (
    <>
      {props.otpSent ? (
        <Button
          type="submit"
          fullWidth
          loading={isConfirming}
          disabled={!props.canSubmit || props.isCancelling || props.isResending}
        >
          {isConfirming ? AUTH_LINK_TEXTS.SUBMITTING_SIGN_IN : AUTH_LINK_TEXTS.SUBMIT_SIGN_IN}
        </Button>
      ) : null}
      <Button
        type="button"
        variant={props.otpSent ? 'secondary' : 'primary'}
        fullWidth
        loading={props.isResending}
        disabled={props.isSubmitting || props.cooldown > 0 || props.isCancelling}
        className="whitespace-normal! text-center leading-tight"
        onClick={props.onRequestOtp}
      >
        {resendLabel}
      </Button>
      <Button
        type="button"
        variant="secondary"
        fullWidth
        loading={props.isCancelling}
        disabled={props.isSubmitting}
        onClick={props.onCancel}
      >
        {props.isCancelling ? AUTH_LINK_TEXTS.CANCELLING : AUTH_LINK_TEXTS.RETURN_TO_LOGIN}
      </Button>
    </>
  );
}

export function LinkOtpForm(props: LinkOtpFormProps) {
  const hintId = useId();
  const canSubmit = props.otpSent && props.otpCode.length === OTP_CODE_LENGTH;
  const alert = resolveAlert(props.actionError, props.otpSent, props.otpDeliveryFailed);

  useEffect(() => {
    if (props.otpSent) props.otpRef.current?.focus();
  }, [props.otpSent, props.otpRef]);

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit && !props.isSubmitting) props.onSubmitOtp();
      }}
    >
      <div className="flex flex-col gap-1.5 text-small text-fg-secondary">
        {props.otpSent ? (
          <p id={hintId}>{AUTH_LINK_TEXTS.OTP_SENT_DESCRIPTION(props.maskedEmail)}</p>
        ) : null}
        <p>{AUTH_LINK_TEXTS.PROVIDER_FUTURE_SIGN_IN(props.provider)}</p>
      </div>
      {props.otpSent ? (
        <>
          <NumericCodeField
            length={OTP_CODE_LENGTH}
            size="compact"
            label={AUTH_LINK_TEXTS.OTP_CODE_LABEL}
            code={props.otpCode}
            error={null}
            isWrong={props.actionError !== null}
            isPending={props.isSubmitting}
            hintId={hintId}
            inputRef={props.otpRef}
            onChange={props.onCodeChange}
          />
          <p className="text-small text-fg-secondary">{AUTH_LINK_TEXTS.OTP_CODE_HINT}</p>
        </>
      ) : null}
      {alert === null ? null : <InlineAlert variant={alert.variant}>{alert.message}</InlineAlert>}
      <OtpActionButtons
        otpSent={props.otpSent}
        canSubmit={canSubmit}
        cooldown={props.cooldown}
        isSubmitting={props.isSubmitting}
        isResending={props.isResending}
        isCancelling={props.isCancelling}
        onRequestOtp={props.onRequestOtp}
        onCancel={props.onCancel}
      />
    </form>
  );
}
