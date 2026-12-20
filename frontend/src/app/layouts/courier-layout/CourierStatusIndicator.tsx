import { useCourierProfile } from '@/entities/courier';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { COURIER_STATUS_META, getCourierStatus } from './courier-status';

// Nothing is shown until /couriers/me answers (a guess could be wrong), and nothing while the
// courier has no vehicle: without one they cannot go on the line at all.
export function CourierStatusIndicator() {
  const profile = useCourierProfile();

  if (profile === null || profile.vehicle === null) {
    return null;
  }

  const { label, dotClass } =
    COURIER_STATUS_META[getCourierStatus(profile.isAvailable, profile.activeOrderId !== null)];

  return (
    <p
      role="status"
      className="inline-flex min-w-0 items-center gap-1.5 text-caption whitespace-nowrap min-[360px]:gap-2 min-[360px]:text-small"
    >
      <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dotClass}`} />
      <TruncatedText text={label} />
    </p>
  );
}
