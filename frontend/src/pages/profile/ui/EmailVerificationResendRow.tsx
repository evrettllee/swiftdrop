import { Button } from '@/shared/ui/button';
import { EMAIL_VERIFICATION_TEXTS } from '../config/verification';

type EmailVerificationResendRowProps = {
  cooldownSeconds: number;
  isResending: boolean;
  isDisabled: boolean;
  onResend: () => void;
};

export function EmailVerificationResendRow({
  cooldownSeconds,
  isResending,
  isDisabled,
  onResend,
}: EmailVerificationResendRowProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      <span className="text-small text-fg-secondary tabular-nums">
        {cooldownSeconds > 0
          ? EMAIL_VERIFICATION_TEXTS.formatCooldown(cooldownSeconds)
          : EMAIL_VERIFICATION_TEXTS.COOLDOWN_READY}
      </span>
      <Button
        type="button"
        variant="secondary"
        className="ms-auto shrink-0"
        loading={isResending}
        disabled={cooldownSeconds > 0 || isDisabled}
        onClick={onResend}
      >
        {EMAIL_VERIFICATION_TEXTS.DIALOG_RESEND}
      </Button>
    </div>
  );
}
