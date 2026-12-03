import { useRoutePreview } from '@/features/route-picker';
import type { SavedAddress } from '@/entities/saved-address';
import { ROUTE_POINT_ORDER, type RoutePointKind } from '@/shared/config';
import { RouteMap } from '@/shared/ui/route-map';
import { Section } from '@/shared/ui/section';
import { CHECKOUT_TEXTS } from '../config/texts';
import type { useCheckout } from '../model/useCheckout';
import { CheckoutRoutePoint } from './CheckoutRoutePoint';

type Checkout = ReturnType<typeof useCheckout>;

type CheckoutRouteProps = {
  route: Checkout['route'];
  field: Checkout['form']['field'];
  apartments: Record<RoutePointKind, string>;
  canSaveAddress: Record<RoutePointKind, boolean>;
  saveAddress: Record<RoutePointKind, boolean>;
  isSubmitting: boolean;
  onToggleSaveAddress: (kind: RoutePointKind, checked: boolean) => void;
  onSelectSavedAddress: (kind: RoutePointKind, address: SavedAddress) => void;
  addressErrors: Checkout['addressErrors'];
};

export function CheckoutRoute({
  route,
  field,
  apartments,
  canSaveAddress,
  saveAddress,
  isSubmitting,
  onToggleSaveAddress,
  onSelectSavedAddress,
  addressErrors,
}: CheckoutRouteProps) {
  const routeLines = useRoutePreview(route.pickup, route.delivery);

  return (
    <Section title={CHECKOUT_TEXTS.SECTION_ROUTE}>
      <RouteMap
        pickup={route.pickup}
        delivery={route.delivery}
        route={routeLines}
        hint={route.hint}
        onPick={route.pickPoint}
        onMove={route.placePoint}
        onRemove={(kind) => route.changeText(kind, '')}
        className="h-50 lg:h-55"
      />
      <div className="flex flex-col gap-4">
        {ROUTE_POINT_ORDER.map((kind) => (
          <CheckoutRoutePoint
            key={kind}
            kind={kind}
            route={route}
            field={field}
            apartmentValue={apartments[kind]}
            canSavePoint={canSaveAddress[kind]}
            isSaveChecked={saveAddress[kind]}
            isSubmitting={isSubmitting}
            onToggleSave={onToggleSaveAddress}
            onSelectSavedAddress={onSelectSavedAddress}
            error={addressErrors[kind] ?? undefined}
          />
        ))}
      </div>
    </Section>
  );
}
