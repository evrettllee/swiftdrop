import { createElement } from 'react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, formatPhone, formatShortDateTime } from '@/shared/lib/format';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';
import type { LiveCourier } from '../lib/courier-state';
import { durationText } from '../lib/courier-view';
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
  if (seenAt === null) {
    return <span className="text-fg-muted">{WORKSPACE_TEXTS.NO_ACTIVITY}</span>;
  }

  return (
    <div className="flex flex-col leading-tight tabular-nums">
      <span>{`${durationText(now - seenAt)} назад`}</span>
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
