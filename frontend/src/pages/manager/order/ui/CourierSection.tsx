import { CarIcon, IdentificationCardIcon, PhoneIcon } from '@phosphor-icons/react';
import {
  CourierRatingBadge,
  formatCourierVehicle,
  formatCourierVehicleShort,
  hasCourierRating,
  VEHICLE_TYPE_META,
} from '@/entities/courier';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, formatPhone, getNameInitials } from '@/shared/lib/format';
import type { ManagerOrderCourier } from '@/shared/staff-api';
import { Avatar } from '@/shared/ui/avatar';
import { LinkButton } from '@/shared/ui/button';
import { OutlineIconLink } from '@/shared/ui/icon-button';
import { Section } from '@/shared/ui/section';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { type QuickViewDetail, UserQuickView } from '@/shared/ui/user-quick-view';
import { MANAGER_ORDER_TEXTS as TEXTS } from '../config/texts';
import { toCourierVehicle } from '../lib/order-facts';

const DETAILS_SEPARATOR = ', ';

type CourierSectionProps = {
  orderId: number;
  courier: ManagerOrderCourier;
};

function buildCourierDetails(courier: ManagerOrderCourier): QuickViewDetail[] {
  const details: QuickViewDetail[] = [];
  const vehicle = courier.vehicle === null ? null : toCourierVehicle(courier.vehicle);

  if (vehicle !== null) {
    const model = [vehicle.brand, vehicle.model].filter((part) => part !== null).join(' ');
    const label = VEHICLE_TYPE_META[vehicle.type].label;
    details.push({
      id: 'vehicle',
      icon: CarIcon,
      label: TEXTS.VEHICLE_LABEL,
      value: model === '' ? label : `${label}, ${model}`,
    });
    if (vehicle.licensePlate !== null && vehicle.licensePlate !== '') {
      details.push({
        id: 'plate',
        icon: IdentificationCardIcon,
        label: TEXTS.PLATE_LABEL,
        value: vehicle.licensePlate,
      });
    }
  }

  if (courier.phone !== null) {
    details.push({
      id: 'phone',
      icon: PhoneIcon,
      label: TEXTS.PHONE,
      value: formatPhone(courier.phone),
    });
  }

  return details;
}

export function CourierSection({ orderId, courier }: CourierSectionProps) {
  const vehicle = courier.vehicle === null ? null : toCourierVehicle(courier.vehicle);
  const phone = courier.phone === null ? null : formatPhone(courier.phone);
  const telHref = courier.phone === null ? null : buildTelHref(courier.phone);
  const details = [vehicle === null ? null : formatCourierVehicle(vehicle), phone]
    .filter((part) => part !== null)
    .join(DETAILS_SEPARATOR);
  const shortDetails = vehicle === null ? null : formatCourierVehicleShort(vehicle);
  const hasRating = hasCourierRating(courier.ratingAverage, courier.ratingCount);
  const actions =
    telHref === null ? undefined : (
      <LinkButton
        variant="secondary"
        href={telHref}
        label={TEXTS.CALL_COURIER}
        icon={<PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
      >
        {TEXTS.CALL}
      </LinkButton>
    );

  return (
    <Section title={TEXTS.SECTION_COURIER}>
      <div className="flex items-center gap-3">
        <UserQuickView
          name={courier.name}
          initials={getNameInitials(courier.name)}
          roleLabel={TEXTS.ROLE_COURIER}
          avatarUrl={courier.avatarUrl}
          participantKey={`${orderId}:courier:${courier.id}`}
          identityMeta={
            hasRating ? (
              <CourierRatingBadge
                ratingAverage={courier.ratingAverage}
                ratingCount={courier.ratingCount}
              />
            ) : (
              <span className="text-small text-fg-secondary">{TEXTS.NO_REVIEWS}</span>
            )
          }
          details={buildCourierDetails(courier)}
          actions={actions}
          triggerClassName="-m-1 flex min-w-0 flex-1 items-center gap-3 p-1"
        >
          <Avatar
            key={courier.avatarUrl ?? 'initials'}
            initials={getNameInitials(courier.name)}
            src={courier.avatarUrl}
          />
          <span className="flex min-w-0 flex-1 flex-col text-start">
            <TruncatedText text={courier.name} className="text-fg" />
            <span className="hidden text-small text-pretty text-fg-secondary tabular-nums lg:inline">
              {details}
            </span>
            {shortDetails === null ? null : (
              <TruncatedText
                text={shortDetails}
                className="text-small text-fg-secondary tabular-nums lg:hidden"
              />
            )}
          </span>
        </UserQuickView>
        {telHref === null ? null : (
          <OutlineIconLink href={telHref} aria-label={TEXTS.CALL_COURIER}>
            <PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </OutlineIconLink>
        )}
      </div>
    </Section>
  );
}
