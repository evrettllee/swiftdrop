import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { EMAIL_VERIFICATION_TEXTS } from '../config/verification';

type EmailVerificationBannerProps = {
  isResending: boolean;
  cooldownSeconds: number;
  resendError: string | null;
  onEnterCode: () => void;
  onResend: () => void;
};

export function EmailVerificationBanner({
  isResending,
  cooldownSeconds,
  resendError,
  onEnterCode,
  onResend,
}: EmailVerificationBannerProps) {
  const resendLabel =
    cooldownSeconds > 0
      ? EMAIL_VERIFICATION_TEXTS.formatCooldown(cooldownSeconds)
      : EMAIL_VERIFICATION_TEXTS.ACTION_RESEND;

  return (
    <div className="flex flex-col gap-3">
      <InlineAlert variant="warning" title={EMAIL_VERIFICATION_TEXTS.BANNER_TITLE}>
        <div className="flex flex-col gap-3">
          <p>{EMAIL_VERIFICATION_TEXTS.BANNER_TEXT}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onEnterCode}>
              {EMAIL_VERIFICATION_TEXTS.ACTION_ENTER_CODE}
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={isResending}
              disabled={cooldownSeconds > 0}
              onClick={onResend}
            >
              {isResending ? EMAIL_VERIFICATION_TEXTS.ACTION_RESENDING : resendLabel}
            </Button>
          </div>
        </div>
      </InlineAlert>
      {resendError === null ? null : <InlineAlert variant="error">{resendError}</InlineAlert>}
    </div>
  );
}
