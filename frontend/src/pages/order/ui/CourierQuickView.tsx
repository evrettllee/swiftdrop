import { CarIcon, ChatTextIcon, IdentificationCardIcon, PhoneIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { CourierRatingBadge, hasCourierRating, VEHICLE_TYPE_META } from '@/entities/courier';
import type { ClientOrderCourier } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, formatPhone, getNameInitials } from '@/shared/lib/format';
import { Button, LinkButton } from '@/shared/ui/button';
import { type QuickViewDetail, UserQuickView } from '@/shared/ui/user-quick-view';
import { ORDER_COURIER_TEXTS } from '../config/tracking';

type CourierData = NonNullable<ClientOrderCourier['courier']>;

type CourierQuickViewProps = {
  orderId: number;
  courier: CourierData;
  onOpenChat?: () => void;
  triggerClassName?: string;
  children: ReactNode;
};

function buildCourierDetails(courier: CourierData): QuickViewDetail[] {
  const details: QuickViewDetail[] = [];
  const vehicle = courier.vehicle;

  if (vehicle !== null) {
    const model = [vehicle.brand, vehicle.model].filter((part) => part !== null).join(' ');
    const label = VEHICLE_TYPE_META[vehicle.type].label;
    details.push({
      id: 'vehicle',
      icon: CarIcon,
      label: ORDER_COURIER_TEXTS.VEHICLE_LABEL,
      value: model === '' ? label : `${label}, ${model}`,
    });
    if (vehicle.licensePlate !== null && vehicle.licensePlate !== '') {
      details.push({
        id: 'plate',
        icon: IdentificationCardIcon,
        label: ORDER_COURIER_TEXTS.PLATE_LABEL,
        value: vehicle.licensePlate,
      });
    }
  }

  if (courier.phone !== undefined) {
    details.push({
      id: 'phone',
      icon: PhoneIcon,
      label: ORDER_COURIER_TEXTS.PHONE_LABEL,
      value: formatPhone(courier.phone),
    });
  }

  return details;
}

export function CourierQuickView({
  orderId,
  courier,
  onOpenChat,
  triggerClassName,
  children,
}: CourierQuickViewProps) {
  const telHref = courier.phone === undefined ? null : buildTelHref(courier.phone);
  const participantKey = `${orderId}:${courier.name}:${courier.vehicle?.type ?? ''}:${courier.vehicle?.licensePlate ?? ''}`;
  const hasRating = hasCourierRating(courier.ratingAverage, courier.ratingCount);
  const actions =
    telHref === null && onOpenChat === undefined ? undefined : (
      <>
        {telHref === null ? null : (
          <LinkButton
            variant="secondary"
            href={telHref}
            label={ORDER_COURIER_TEXTS.CALL}
            icon={<PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          >
            {ORDER_COURIER_TEXTS.CALL_SHORT}
          </LinkButton>
        )}
        {onOpenChat === undefined ? null : (
          <Button
            variant="secondary"
            onClick={onOpenChat}
            icon={<ChatTextIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          >
            {ORDER_COURIER_TEXTS.OPEN_CHAT}
          </Button>
        )}
      </>
    );

  return (
    <UserQuickView
      name={courier.name}
      initials={getNameInitials(courier.name)}
      roleLabel={ORDER_COURIER_TEXTS.COURIER_ROLE}
      avatarUrl={courier.avatarUrl}
      participantKey={participantKey}
      identityMeta={
        hasRating ? (
          <CourierRatingBadge
            ratingAverage={courier.ratingAverage}
            ratingCount={courier.ratingCount}
          />
        ) : (
          <span className="text-small text-fg-secondary">{ORDER_COURIER_TEXTS.NO_REVIEWS}</span>
        )
      }
      details={buildCourierDetails(courier)}
      actions={actions}
      triggerClassName={triggerClassName}
    >
      {children}
    </UserQuickView>
  );
}
