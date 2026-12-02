import { Button } from '@/shared/ui/button';
import { Divider } from '@/shared/ui/divider';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Panel } from '@/shared/ui/panel';
import type { ProfileResponse } from '../api/profile-api';
import { SECURITY_TEXTS } from '../config/security';
import { OAUTH_PROVIDER_LABELS, PROFILE_TEXTS } from '../config/texts';
import { EmailStatusBadge } from './EmailStatusBadge';
import { PersonalInfoForm } from './PersonalInfoForm';

type PersonalInfoCardProps = {
  profile: ProfileResponse;
  isCancellingPendingEmail: boolean;
  onProfileUpdated: (next: ProfileResponse) => void;
  onOpenEmailChange: () => void;
  onCancelPendingEmail: () => void;
};

export function PersonalInfoCard({
  profile,
  isCancellingPendingEmail,
  onProfileUpdated,
  onOpenEmailChange,
  onCancelPendingEmail,
}: PersonalInfoCardProps) {
  const canStartEmailChange = profile.hasPassword || profile.emailVerified;
  const formKey = `${profile.userId}-${profile.firstName}-${profile.lastName}-${profile.phone ?? ''}`;

  return (
    <Panel title={PROFILE_TEXTS.PERSONAL_SECTION_TITLE}>
      <PersonalInfoForm key={formKey} profile={profile} onProfileUpdated={onProfileUpdated} />
      <Divider />
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-small font-semibold">{PROFILE_TEXTS.PROFILE_EMAIL}</span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-small text-fg-secondary">{profile.email}</span>
              <EmailStatusBadge isVerified={profile.emailVerified} />
            </div>
          </div>
          <Button variant="secondary" disabled={!canStartEmailChange} onClick={onOpenEmailChange}>
            {PROFILE_TEXTS.EMAIL_CHANGE_ACTION}
          </Button>
        </div>
        {profile.pendingEmailChange === null ? null : (
          <InlineAlert variant="info" title={PROFILE_TEXTS.PENDING_EMAIL_TITLE}>
            <div className="flex flex-col gap-3">
              <p>{profile.pendingEmailChange.targetEmail}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={onOpenEmailChange}>{PROFILE_TEXTS.PENDING_EMAIL_RESUME}</Button>
                <Button
                  variant="secondary"
                  loading={isCancellingPendingEmail}
                  onClick={onCancelPendingEmail}
                >
                  {isCancellingPendingEmail
                    ? PROFILE_TEXTS.PENDING_EMAIL_CANCELLING
                    : PROFILE_TEXTS.PENDING_EMAIL_CANCEL}
                </Button>
              </div>
            </div>
          </InlineAlert>
        )}
        {!canStartEmailChange ? (
          <p className="text-small text-fg-secondary">
            {SECURITY_TEXTS.EMAIL_UNVERIFIED_OAUTH_NOTICE}
          </p>
        ) : null}
      </div>
      {profile.oauthProviders.length === 0 ? null : (
        <>
          <Divider />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-small font-semibold">{PROFILE_TEXTS.OAUTH_SECTION_LABEL}</span>
            <div className="flex flex-wrap gap-2">
              {profile.oauthProviders.map((provider) => (
                <span
                  key={provider}
                  className="inline-flex items-center rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-small font-semibold text-fg"
                >
                  {OAUTH_PROVIDER_LABELS[provider]}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </Panel>
  );
}
