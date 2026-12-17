import {
  COUNTDOWN_URGENCY,
  type CountdownUrgency,
  type CountdownView,
} from '../lib/search-countdown';

const URGENCY_CLASSES: Record<CountdownUrgency, string> = {
  [COUNTDOWN_URGENCY.NORMAL]: 'text-small text-fg tabular-nums',
  [COUNTDOWN_URGENCY.WARNING]: 'text-small font-medium text-warning tabular-nums',
  [COUNTDOWN_URGENCY.CRITICAL]: 'text-small font-semibold text-danger tabular-nums',
};

type DeadlineCountdownProps = {
  label: string;
  view: CountdownView;
};

export function DeadlineCountdown({ label, view }: DeadlineCountdownProps) {
  return (
    <p className={URGENCY_CLASSES[view.urgency]}>
      {label}: <span className="tabular-nums">{view.text}</span>
    </p>
  );
}
