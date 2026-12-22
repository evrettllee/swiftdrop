import { CarIcon, PhoneIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { VehicleType } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, formatPhone, getNameInitials } from '@/shared/lib/format';
import { LinkButton } from '@/shared/ui/button';
import { type QuickViewDetail, UserQuickView } from '@/shared/ui/user-quick-view';
import { VEHICLE_TYPE_META } from '../config/vehicle-types';
import { hasCourierRating } from '../lib/courier-rating';
import { CourierRatingBadge } from './CourierRatingBadge';

const COURIER_QUICK_VIEW_TEXTS = {
  ROLE_COURIER: 'Курьер',
  VEHICLE_LABEL: 'Транспорт',
  PHONE_LABEL: 'Телефон',
  NO_REVIEWS: 'Нет отзывов',
  CALL_COURIER: 'Позвонить курьеру',
  CALL: 'Позвонить',
} as const;

export type CourierQuickViewProps = {
  courierId: number;
  name: string;
  avatarUrl: string | null;
  vehicleType: VehicleType | null;
  phone?: string | null;
  ratingAverage: number | null;
  ratingCount: number;
  extraDetails?: readonly QuickViewDetail[];
  triggerClassName?: string;
  children: ReactNode;
};

function buildDetails(
  vehicleType: VehicleType | null,
  phone: string | null | undefined,
  extraDetails: readonly QuickViewDetail[],
): QuickViewDetail[] {
  const details: QuickViewDetail[] = [];

  if (vehicleType !== null) {
    details.push({
      id: 'vehicle',
      icon: CarIcon,
      label: COURIER_QUICK_VIEW_TEXTS.VEHICLE_LABEL,
      value: VEHICLE_TYPE_META[vehicleType].label,
    });
  }

  if (phone !== null && phone !== undefined && phone !== '') {
    details.push({
      id: 'phone',
      icon: PhoneIcon,
      label: COURIER_QUICK_VIEW_TEXTS.PHONE_LABEL,
      value: formatPhone(phone),
    });
  }

  return [...details, ...extraDetails];
}

export function CourierQuickView({
  courierId,
  name,
  avatarUrl,
  vehicleType,
  phone,
  ratingAverage,
  ratingCount,
  extraDetails = [],
  triggerClassName,
  children,
}: CourierQuickViewProps) {
  const telHref =
    phone === null || phone === undefined || phone === '' ? null : buildTelHref(phone);
  const hasRating = hasCourierRating(ratingAverage, ratingCount);
  const actions =
    telHref === null ? undefined : (
      <LinkButton
        variant="secondary"
        href={telHref}
        label={COURIER_QUICK_VIEW_TEXTS.CALL_COURIER}
        icon={<PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
      >
        {COURIER_QUICK_VIEW_TEXTS.CALL}
      </LinkButton>
    );

  return (
    <UserQuickView
      name={name}
      initials={getNameInitials(name)}
      roleLabel={COURIER_QUICK_VIEW_TEXTS.ROLE_COURIER}
      avatarUrl={avatarUrl}
      participantKey={`courier:${courierId}`}
      identityMeta={
        hasRating ? (
          <CourierRatingBadge ratingAverage={ratingAverage} ratingCount={ratingCount} />
        ) : (
          <span className="text-small text-fg-secondary">
            {COURIER_QUICK_VIEW_TEXTS.NO_REVIEWS}
          </span>
        )
      }
      details={buildDetails(vehicleType, phone, extraDetails)}
      actions={actions}
      triggerClassName={triggerClassName}
    >
      {children}
    </UserQuickView>
  );
}
