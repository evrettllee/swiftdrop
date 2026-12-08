import { useId } from 'react';
import type { SavedAddress } from '@/entities/saved-address';
import {
  ADDRESS_PLACEHOLDER,
  APARTMENT_MAX_LENGTH,
  ROUTE_POINT,
  ROUTE_POINT_LABELS,
  type RoutePointKind,
} from '@/shared/config';
import { AddressField } from '@/shared/ui/address-field';
import { Checkbox } from '@/shared/ui/checkbox';
import { Input } from '@/shared/ui/input';
import { RoutePointMark } from '@/shared/ui/route-point-mark';
import { CHECKOUT_FIELD } from '../config/checkout-form';
import { CHECKOUT_SAVE_ADDRESS_TEXTS, CHECKOUT_TEXTS } from '../config/texts';
import type { useCheckout } from '../model/useCheckout';
import { SavedAddressPicker } from './SavedAddressPicker';

const APARTMENT_FIELD = {
  [ROUTE_POINT.PICKUP]: CHECKOUT_FIELD.PICKUP_APARTMENT,
  [ROUTE_POINT.DELIVERY]: CHECKOUT_FIELD.DELIVERY_APARTMENT,
} as const;

type Checkout = ReturnType<typeof useCheckout>;

type CheckoutRoutePointProps = {
  kind: RoutePointKind;
  route: Checkout['route'];
  field: Checkout['form']['field'];
  apartmentValue: string;
  canSavePoint: boolean;
  isSaveChecked: boolean;
  isSubmitting: boolean;
  onToggleSave: (kind: RoutePointKind, checked: boolean) => void;
  onSelectSavedAddress: (kind: RoutePointKind, address: SavedAddress) => void;
  error: string | undefined;
};

export function CheckoutRoutePoint({
  kind,
  route,
  field,
  apartmentValue,
  canSavePoint,
  isSaveChecked,
  isSubmitting,
  onToggleSave,
  onSelectSavedAddress,
  error,
}: CheckoutRoutePointProps) {
  const titleId = useId();
  const point = kind === ROUTE_POINT.PICKUP ? route.pickup : route.delivery;

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={titleId} className="flex items-center gap-2 text-body font-semibold">
          <RoutePointMark kind={kind} />
          {ROUTE_POINT_LABELS[kind]}
        </h3>
        <SavedAddressPicker
          kind={kind}
          selectedPoint={point}
          selectedParts={route.parts[kind]}
          apartmentValue={apartmentValue}
          onSelect={(address) => onSelectSavedAddress(kind, address)}
        />
      </div>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_160px] lg:gap-6">
        <AddressField
          label={CHECKOUT_TEXTS.ADDRESS}
          placeholder={ADDRESS_PLACEHOLDER}
          value={route.texts[kind]}
          onChange={(text) => route.changeText(kind, text)}
          onSelect={(suggestion) => route.selectSuggestion(kind, suggestion)}
          onFocus={() => route.setTarget(kind)}
          isLookingUp={route.lookingUp[kind]}
          error={error}
        />
        <Input
          label={CHECKOUT_TEXTS.APARTMENT}
          placeholder={CHECKOUT_TEXTS.APARTMENT_PLACEHOLDER}
          maxLength={APARTMENT_MAX_LENGTH}
          autoComplete="off"
          {...field(APARTMENT_FIELD[kind])}
        />
      </div>
      {canSavePoint ? (
        <Checkbox
          label={CHECKOUT_SAVE_ADDRESS_TEXTS.LABEL}
          checked={isSaveChecked}
          disabled={isSubmitting}
          onChange={(event) => onToggleSave(kind, event.target.checked)}
        />
      ) : null}
    </div>
  );
}
