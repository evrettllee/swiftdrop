import { Button } from '@/shared/ui/button';
import { Divider } from '@/shared/ui/divider';
import { Panel } from '@/shared/ui/panel';
import type { OAuthProvider } from '../api/profile-api';
import { SECURITY_TEXTS } from '../config/security';
import { OAUTH_PROVIDER_LABELS } from '../config/texts';

type AccountSecurityCardProps = {
  hasPassword: boolean;
  emailVerified: boolean;
  oauthProviders: readonly OAuthProvider[];
  showPasswordRow?: boolean;
  onOpenPasswordDialog: () => void;
  onOpenEndSessionsDialog: () => void;
};

export function AccountSecurityCard({
  hasPassword,
  emailVerified,
  oauthProviders,
  showPasswordRow = true,
  onOpenPasswordDialog,
  onOpenEndSessionsDialog,
}: AccountSecurityCardProps) {
  const canAuthorizeSecurity = hasPassword || emailVerified;
  const providerList = oauthProviders.map((item) => OAUTH_PROVIDER_LABELS[item]).join(', ');
  const passwordDescription = hasPassword
    ? SECURITY_TEXTS.PASSWORD_SET_STATUS
    : SECURITY_TEXTS.PASSWORD_OAUTH_STATUS(providerList || OAUTH_PROVIDER_LABELS.google);

  return (
    <Panel title={SECURITY_TEXTS.SECTION_TITLE}>
      {showPasswordRow ? (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-small font-semibold">{SECURITY_TEXTS.PASSWORD_ROW_TITLE}</span>
              <span className="text-small text-fg-secondary">{passwordDescription}</span>
            </div>
            <Button
              variant="secondary"
              disabled={!canAuthorizeSecurity}
              onClick={onOpenPasswordDialog}
            >
              {hasPassword
                ? SECURITY_TEXTS.PASSWORD_CHANGE_BUTTON
                : SECURITY_TEXTS.PASSWORD_CREATE_BUTTON}
            </Button>
          </div>
          <Divider />
        </>
      ) : null}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-small font-semibold">{SECURITY_TEXTS.SESSIONS_ROW_TITLE}</span>
          <span className="text-small text-fg-secondary">{SECURITY_TEXTS.SESSIONS_ROW_DESC}</span>
        </div>
        <Button
          variant="secondary"
          disabled={!canAuthorizeSecurity}
          onClick={onOpenEndSessionsDialog}
        >
          {SECURITY_TEXTS.SESSIONS_END_BUTTON}
        </Button>
      </div>
      {!canAuthorizeSecurity ? (
        <p className="text-small text-fg-secondary">
          {SECURITY_TEXTS.EMAIL_UNVERIFIED_OAUTH_NOTICE}
        </p>
      ) : null}
    </Panel>
  );
}
