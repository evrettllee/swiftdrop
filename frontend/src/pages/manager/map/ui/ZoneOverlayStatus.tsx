import { WarningIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { MANAGER_MAP_TEXTS as TEXTS } from '../config/texts';
import { ZONE_OVERLAY_STATUS, type ZoneOverlayStatusValue } from '../lib/zone-overlay';

const STATUS_BADGE_CLASS =
  'absolute start-3 top-3 flex max-w-[calc(100%-5.5rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border bg-surface px-3 py-1.5 text-caption text-fg shadow-md';

const MESSAGES: Partial<Record<ZoneOverlayStatusValue, string>> = {
  [ZONE_OVERLAY_STATUS.LOADING]: TEXTS.ZONES_LOADING,
  [ZONE_OVERLAY_STATUS.EMPTY]: TEXTS.ZONES_EMPTY,
  [ZONE_OVERLAY_STATUS.PARTIAL]: TEXTS.ZONES_PARTIAL_FAILED,
  [ZONE_OVERLAY_STATUS.FAILED]: TEXTS.ZONES_LOAD_FAILED,
};

type ZoneOverlayStatusProps = {
  status: ZoneOverlayStatusValue;
  onRetry: () => void;
};

export function ZoneOverlayStatus({ status, onRetry }: ZoneOverlayStatusProps) {
  const message = MESSAGES[status];

  if (message === undefined) {
    return null;
  }

  const isWarning = status === ZONE_OVERLAY_STATUS.PARTIAL || status === ZONE_OVERLAY_STATUS.FAILED;

  return (
    <div
      role="status"
      className={joinClassNames(
        STATUS_BADGE_CLASS,
        isWarning ? 'pointer-events-auto' : 'pointer-events-none',
      )}
    >
      {isWarning ? (
        <WarningIcon
          size={ICON_SIZE.SMALL}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="shrink-0 text-warning"
        />
      ) : null}
      <span>{message}</span>
      {isWarning ? (
        <button
          type="button"
          onClick={onRetry}
          className="cursor-pointer rounded-xs font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
        >
          {TEXTS.RETRY}
        </button>
      ) : null}
    </div>
  );
}
