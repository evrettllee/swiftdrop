import { markOAuthFlowStarted } from '@/shared/session';
import { LinkButton } from '@/shared/ui/button';
import { GoogleMark, YandexMark } from '@/shared/ui/oauth-marks';
import { OAUTH_START_URLS } from '../config/oauth';
import { AUTH_TEXTS } from '../config/texts';
import { LegalLinks } from './LegalLinks';

type OAuthButtonsProps = {
  // The consent note is shown on login only.
  showConsent?: boolean;
};

export function OAuthButtons({ showConsent = false }: OAuthButtonsProps) {
  return (
    <div className="flex flex-col gap-3">
      <LinkButton
        variant="secondary"
        fullWidth
        href={OAUTH_START_URLS.google}
        onClick={markOAuthFlowStarted}
        icon={<GoogleMark className="me-1 shrink-0" />}
      >
        {AUTH_TEXTS.OAUTH_GOOGLE}
      </LinkButton>
      <LinkButton
        variant="secondary"
        fullWidth
        href={OAUTH_START_URLS.yandex}
        onClick={markOAuthFlowStarted}
        icon={<YandexMark className="me-1" />}
      >
        {AUTH_TEXTS.OAUTH_YANDEX}
      </LinkButton>
      {showConsent ? (
        <p className="w-full pt-1 text-center text-small text-fg-secondary">
          {AUTH_TEXTS.OAUTH_CONSENT} <LegalLinks />.
        </p>
      ) : null}
    </div>
  );
}
