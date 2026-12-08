import { CheckCircleIcon, WarningIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { EMAIL_VERIFICATION_TEXTS } from '../config/verification';

type EmailStatusBadgeProps = {
  isVerified: boolean;
};

export function EmailStatusBadge({ isVerified }: EmailStatusBadgeProps) {
  const Icon = isVerified ? CheckCircleIcon : WarningIcon;
  const toneClass = isVerified ? 'text-success' : 'text-warning';
  const label = isVerified
    ? EMAIL_VERIFICATION_TEXTS.STATUS_VERIFIED
    : EMAIL_VERIFICATION_TEXTS.STATUS_UNVERIFIED;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-small font-semibold ${toneClass}`}
    >
      <Icon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
