import { createElement } from 'react';
import { ICON_SIZE, ICON_WEIGHT, MS_PER_MINUTE } from '@/shared/config';
import {
  buildTelHref,
  formatElapsedFromMs,
  formatPhone,
  formatShortDateTime,
} from '@/shared/lib/format';
import { Tooltip } from '@/shared/ui/tooltip';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';
import type { LiveCourier } from '../lib/courier-state';
import { durationText, elapsedPositionMs } from '../lib/courier-view';
import { vehicleIcon, vehicleLabel } from '../lib/vehicle';

export function CourierPhoneCell({ phone }: { phone: string | null }) {
  const telHref = phone === null ? null : buildTelHref(phone);

  if (phone === null || telHref === null) {
    return <span className="text-fg-muted">{WORKSPACE_TEXTS.NO_PHONE}</span>;
  }

  return (
    <a href={telHref} className="text-accent tabular-nums hover:underline">
      {formatPhone(phone) ?? phone}
    </a>
  );
}

export function CourierActivityCell({ seenAt, now }: { seenAt: number | null; now: number }) {
  const elapsedMs = elapsedPositionMs(seenAt, now);

  if (seenAt === null || elapsedMs === null) {
    return <span className="text-fg-muted">{WORKSPACE_TEXTS.NO_ACTIVITY}</span>;
  }

  const elapsed = elapsedMs >= MS_PER_MINUTE ? formatElapsedFromMs(elapsedMs) : null;

  return (
    <div className="flex flex-col leading-tight tabular-nums">
      <Tooltip content={elapsed?.full ?? ''} enabled={elapsed?.hasOmittedUnits === true}>
        <span>{`${durationText(elapsedMs)} назад`}</span>
      </Tooltip>
      <span className="text-caption text-fg-secondary">
        {formatShortDateTime(new Date(seenAt))}
      </span>
    </div>
  );
}

export function CourierVehicleCell({ vehicleType }: { vehicleType: LiveCourier['vehicleType'] }) {
  return (
    <span className="inline-flex max-w-28 items-center gap-1.5 leading-tight">
      {createElement(vehicleIcon(vehicleType), {
        size: ICON_SIZE.MEDIUM,
        weight: ICON_WEIGHT,
        'aria-hidden': true,
        className: 'shrink-0 text-fg-secondary',
      })}
      <span className={vehicleType === null ? 'text-fg-muted' : undefined}>
        {vehicleLabel(vehicleType)}
      </span>
    </span>
  );
}
