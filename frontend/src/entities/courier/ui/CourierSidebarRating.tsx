import { StarIcon } from '@phosphor-icons/react';
import { formatRating } from '@/shared/lib/format';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { hasCourierRating } from '../lib/courier-rating';
import {
  COURIER_PROFILE_STATUS,
  useCourierProfile,
  useCourierProfileStatus,
} from '../model/courier-profile';

const EMPTY_LABEL = 'Нет отзывов';

export function CourierSidebarRating() {
  const status = useCourierProfileStatus();
  const profile = useCourierProfile();

  if (status !== COURIER_PROFILE_STATUS.READY || profile === null) {
    return null;
  }

  if (!hasCourierRating(profile.ratingAverage, profile.ratingCount)) {
    return <TruncatedText text={EMPTY_LABEL} className="text-caption text-fg-secondary" />;
  }

  return (
    <span className="inline-flex items-center gap-1 text-caption text-fg-secondary tabular-nums">
      <StarIcon size={12} weight="fill" aria-hidden="true" className="shrink-0 text-star" />
      <span className="font-semibold text-fg">{formatRating(profile.ratingAverage)}</span>
      <span>({profile.ratingCount})</span>
    </span>
  );
}
