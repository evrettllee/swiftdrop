import { NavigationArrowIcon, PhoneIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { useCourierPosition } from '@/entities/courier';
import type { VehicleType } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, formatPhone } from '@/shared/lib/format';
import type { GeoPoint } from '@/shared/lib/geo';
import { LinkButton } from '@/shared/ui/button';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { ORDER_TEXTS } from '../config/texts';
import { buildNavigatorHref } from '../lib/order-links';

type StopContactProps = {
  role: string;
  contact: { name: string; phone: string | null };
  callLabel: string;
  point: GeoPoint;
  vehicle: VehicleType;
  chatButton: ReactNode;
  renderIdentity?: (content: ReactNode) => ReactNode;
  avatar?: ReactNode;
};

export function StopContact({
  role,
  contact,
  callLabel,
  point,
  vehicle,
  chatButton,
  renderIdentity,
  avatar,
}: StopContactProps) {
  const { phone } = contact;
  const telHref = phone === null ? null : buildTelHref(phone);
  const position = useCourierPosition();
  const identityContent = (
    <span className="flex min-w-0 items-center gap-2.5">
      {avatar}
      <TruncatedText text={contact.name} className="min-w-0" />
    </span>
  );

  return (
    <>
      <dl className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:gap-6">
        <div className="flex min-w-0 flex-col gap-1">
          <dt className="text-small text-fg-secondary">{role}</dt>
          <dd className="min-w-0">
            {renderIdentity ? renderIdentity(identityContent) : contact.name}
          </dd>
        </div>
        {phone === null ? null : (
          <div className="flex min-w-0 flex-col">
            <dt className="text-small text-fg-secondary">{ORDER_TEXTS.PHONE}</dt>
            <dd className="tabular-nums">{formatPhone(phone)}</dd>
          </div>
        )}
      </dl>
      {/* The navigator opens in a new tab: the cabinet keeps sending the position. */}
      <div className="flex flex-col gap-2 lg:flex-row">
        <LinkButton
          variant="secondary"
          href={buildNavigatorHref(point, vehicle, position)}
          isExternal
          icon={
            <NavigationArrowIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          }
        >
          {ORDER_TEXTS.ROUTE}
        </LinkButton>
        {telHref === null ? null : (
          <LinkButton
            variant="secondary"
            href={telHref}
            label={callLabel}
            icon={<PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          >
            {ORDER_TEXTS.CALL}
          </LinkButton>
        )}
        {chatButton}
      </div>
    </>
  );
}
