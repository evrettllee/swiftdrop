import { AuthFrame } from '@/shared/ui/auth-frame';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Spinner } from '@/shared/ui/spinner';
import { OAUTH_LINK_CONFIRMATION_METHOD } from '../api/oauth-link-api';
import { AUTH_LINK_TEXTS } from '../config/auth-link-texts';
import { useOAuthLinkPage } from '../model/useOAuthLinkPage';
import { LinkOtpForm } from './LinkOtpForm';

function resolveHeading(flow: ReturnType<typeof useOAuthLinkPage>): string {
  if (flow.isLoading) return AUTH_LINK_TEXTS.LOADING;
  if (flow.terminalError !== null || flow.pending === null) return AUTH_LINK_TEXTS.EXPIRED_HEADING;
  if (flow.pending.confirmationMethod === OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST) {
    return AUTH_LINK_TEXTS.VERIFY_EMAIL_HEADING;
  }
  return AUTH_LINK_TEXTS.CONFIRM_SIGN_IN_HEADING;
}

function NoticeView({
  variant,
  message,
  isCancelling,
  onReturn,
}: {
  variant: 'error' | 'warning';
  message: string;
  isCancelling: boolean;
  onReturn: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <InlineAlert variant={variant}>{message}</InlineAlert>
      <Button variant="secondary" fullWidth loading={isCancelling} onClick={onReturn}>
        {isCancelling ? AUTH_LINK_TEXTS.CANCELLING : AUTH_LINK_TEXTS.RETURN_TO_LOGIN}
      </Button>
    </div>
  );
}

export function AuthLinkPage() {
  const flow = useOAuthLinkPage();
  const pending = flow.pending;

  return (
    <AuthFrame>
      <div className="flex flex-col gap-4">
        <h1 className="text-heading-md font-semibold text-balance">{resolveHeading(flow)}</h1>

        {flow.isLoading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : flow.terminalError !== null || pending === null ? (
          <NoticeView
            variant="error"
            message={flow.terminalError ?? AUTH_LINK_TEXTS.GENERIC_ERROR}
            isCancelling={flow.isCancelling}
            onReturn={() => void flow.cancelAndReturn()}
          />
        ) : pending.confirmationMethod === OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST ? (
          <NoticeView
            variant="warning"
            message={AUTH_LINK_TEXTS.VERIFY_EMAIL_DESCRIPTION(pending.provider)}
            isCancelling={flow.isCancelling}
            onReturn={() => void flow.cancelAndReturn()}
          />
        ) : (
          <LinkOtpForm
            provider={pending.provider}
            maskedEmail={pending.maskedEmail}
            otpSent={pending.otpSent}
            otpDeliveryFailed={pending.otpDeliveryFailed}
            actionError={flow.actionError}
            otpCode={flow.otpCode}
            cooldown={flow.cooldown}
            isSubmitting={flow.isSubmitting}
            isResending={flow.isResending}
            isCancelling={flow.isCancelling}
            otpRef={flow.otpRef}
            onCodeChange={flow.changeOtpCode}
            onRequestOtp={() => void flow.sendOtp()}
            onSubmitOtp={() => void flow.submitOtp()}
            onCancel={() => void flow.cancelAndReturn()}
          />
        )}
      </div>
    </AuthFrame>
  );
}
