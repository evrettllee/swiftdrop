import { AuthFrame } from '@/shared/ui/auth-frame';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { GoogleMark, YandexMark } from '@/shared/ui/oauth-marks';
import { Spinner } from '@/shared/ui/spinner';
import { OAUTH_LINK_CONFIRMATION_METHOD, OAUTH_PROVIDER } from '../api/oauth-link-api';
import { AUTH_LINK_TEXTS } from '../config/auth-link-texts';
import { useOAuthLinkPage } from '../model/useOAuthLinkPage';
import { LinkOtpForm } from './LinkOtpForm';

function resolveHeading(flow: ReturnType<typeof useOAuthLinkPage>): string {
  if (flow.isLoading) return AUTH_LINK_TEXTS.LOADING;
  if (flow.terminalError !== null) return AUTH_LINK_TEXTS.EXPIRED_HEADING;
  const provider = flow.pending?.provider;
  const method = flow.pending?.confirmationMethod;
  if (method === OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST) {
    return AUTH_LINK_TEXTS.VERIFY_EMAIL_HEADING;
  }
  if (method === OAUTH_LINK_CONFIRMATION_METHOD.OTP && provider) {
    return AUTH_LINK_TEXTS.OTP_HEADING(provider);
  }
  return provider ? AUTH_LINK_TEXTS.CONNECT_HEADING(provider) : AUTH_LINK_TEXTS.EXPIRED_HEADING;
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

function ConsentView({
  actionError,
  isSubmitting,
  isCancelling,
  onConfirm,
  onCancel,
}: {
  actionError: string | null;
  isSubmitting: boolean;
  isCancelling: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-small text-fg-secondary">{AUTH_LINK_TEXTS.CONSENT_DESCRIPTION}</p>
      {actionError === null ? null : <InlineAlert variant="error">{actionError}</InlineAlert>}
      <Button
        type="button"
        fullWidth
        loading={isSubmitting}
        disabled={isCancelling}
        onClick={onConfirm}
      >
        {isSubmitting ? AUTH_LINK_TEXTS.SUBMITTING_CONNECT : AUTH_LINK_TEXTS.SUBMIT_CONNECT}
      </Button>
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
    </div>
  );
}

export function AuthLinkPage() {
  const flow = useOAuthLinkPage();
  const provider = flow.pending?.provider;
  const method = flow.pending?.confirmationMethod;

  return (
    <AuthFrame>
      <div className="flex items-center gap-2.5">
        {provider === OAUTH_PROVIDER.GOOGLE ? <GoogleMark /> : null}
        {provider === OAUTH_PROVIDER.YANDEX ? <YandexMark /> : null}
        <h1 className="text-heading-md font-semibold text-balance">{resolveHeading(flow)}</h1>
      </div>

      {flow.isLoading ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : flow.terminalError !== null ? (
        <NoticeView
          variant="error"
          message={flow.terminalError}
          isCancelling={flow.isCancelling}
          onReturn={() => void flow.cancelAndReturn()}
        />
      ) : method === OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST ? (
        <NoticeView
          variant="warning"
          message={AUTH_LINK_TEXTS.VERIFY_EMAIL_DESCRIPTION(provider ?? OAUTH_PROVIDER.GOOGLE)}
          isCancelling={flow.isCancelling}
          onReturn={() => void flow.cancelAndReturn()}
        />
      ) : method === OAUTH_LINK_CONFIRMATION_METHOD.CONSENT ? (
        <ConsentView
          actionError={flow.actionError}
          isSubmitting={flow.isSubmitting}
          isCancelling={flow.isCancelling}
          onConfirm={() => void flow.submitConsent()}
          onCancel={() => void flow.cancelAndReturn()}
        />
      ) : (
        <LinkOtpForm
          actionError={flow.actionError}
          hasSentOtp={flow.hasSentOtp}
          otpCode={flow.otpCode}
          cooldown={flow.cooldown}
          isSubmitting={flow.isSubmitting}
          isCancelling={flow.isCancelling}
          otpRef={flow.otpRef}
          onCodeChange={flow.changeOtpCode}
          onRequestOtp={() => void flow.sendOtp()}
          onSubmitOtp={() => void flow.submitOtp()}
          onCancel={() => void flow.cancelAndReturn()}
        />
      )}
    </AuthFrame>
  );
}
