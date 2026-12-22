import { KeyIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { Divider } from '@/shared/ui/divider';
import { GoogleMark, YandexMark } from '@/shared/ui/oauth-marks';
import { Panel } from '@/shared/ui/panel';
import { OAUTH_PROVIDER_VALUES, type OAuthProvider } from '../api/profile-api';
import { PROVIDER_TITLE, SIGN_IN_METHODS_TEXTS } from '../config/sign-in-methods';

type SignInMethodsCardProps = {
  hasPassword: boolean;
  emailVerified: boolean;
  oauthProviders: readonly OAuthProvider[];
  onOpenPasswordDialog: () => void;
  onConnectProvider: (provider: OAuthProvider) => void;
  onDisconnectProvider: (provider: OAuthProvider) => void;
};

function ProviderMethodRow({
  provider,
  isConnected,
  canAuthorize,
  isLastMethod,
  onConnect,
  onDisconnect,
}: {
  provider: OAuthProvider;
  isConnected: boolean;
  canAuthorize: boolean;
  isLastMethod: boolean;
  onConnect: (provider: OAuthProvider) => void;
  onDisconnect: (provider: OAuthProvider) => void;
}) {
  const isDisconnectBlocked = isConnected && isLastMethod;
  return (
    <div className="flex flex-col gap-3">
      <Divider />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          {provider === 'google' ? <GoogleMark /> : <YandexMark />}
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-small font-semibold">{PROVIDER_TITLE[provider]}</span>
            <span className="text-small text-fg-secondary">
              {isConnected ? SIGN_IN_METHODS_TEXTS.CONNECTED : SIGN_IN_METHODS_TEXTS.DISCONNECTED}
            </span>
          </div>
        </div>
        <Button
          variant="secondary"
          disabled={isConnected ? isDisconnectBlocked || !canAuthorize : !canAuthorize}
          className="w-full lg:w-auto"
          onClick={() => (isConnected ? onDisconnect(provider) : onConnect(provider))}
        >
          {isConnected
            ? SIGN_IN_METHODS_TEXTS.DISCONNECT_BUTTON
            : SIGN_IN_METHODS_TEXTS.CONNECT_BUTTON}
        </Button>
      </div>
      {isDisconnectBlocked ? (
        <p className="text-small text-fg-secondary">{SIGN_IN_METHODS_TEXTS.LAST_METHOD_NOTICE}</p>
      ) : null}
    </div>
  );
}

export function SignInMethodsCard({
  hasPassword,
  emailVerified,
  oauthProviders,
  onOpenPasswordDialog,
  onConnectProvider,
  onDisconnectProvider,
}: SignInMethodsCardProps) {
  const canManagePassword = hasPassword || emailVerified;
  const isLastMethod = !hasPassword && oauthProviders.length <= 1;

  return (
    <Panel title={SIGN_IN_METHODS_TEXTS.SECTION_TITLE}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <KeyIcon
            size={ICON_SIZE.MEDIUM}
            weight={ICON_WEIGHT}
            aria-hidden="true"
            className="shrink-0 text-fg-secondary"
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-small font-semibold">
              {SIGN_IN_METHODS_TEXTS.PASSWORD_ROW_TITLE}
            </span>
            <span className="text-small text-fg-secondary">
              {hasPassword
                ? SIGN_IN_METHODS_TEXTS.PASSWORD_SET
                : SIGN_IN_METHODS_TEXTS.PASSWORD_UNSET}
            </span>
          </div>
        </div>
        <Button
          variant="secondary"
          disabled={!canManagePassword}
          className="w-full lg:w-auto"
          onClick={onOpenPasswordDialog}
        >
          {hasPassword
            ? SIGN_IN_METHODS_TEXTS.PASSWORD_CHANGE
            : SIGN_IN_METHODS_TEXTS.PASSWORD_CREATE}
        </Button>
      </div>
      {OAUTH_PROVIDER_VALUES.map((provider) => (
        <ProviderMethodRow
          key={provider}
          provider={provider}
          isConnected={oauthProviders.includes(provider)}
          canAuthorize={emailVerified}
          isLastMethod={isLastMethod}
          onConnect={onConnectProvider}
          onDisconnect={onDisconnectProvider}
        />
      ))}
      {emailVerified ? null : (
        <p className="text-small text-fg-secondary">
          {SIGN_IN_METHODS_TEXTS.VERIFY_EMAIL_FIRST_NOTICE}
        </p>
      )}
    </Panel>
  );
}
