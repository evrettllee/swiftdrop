import { OrderSupportEntry } from '@/features/order-support-entry';
import { ParcelBasicFacts, ParcelFact, ParcelFacts } from '@/entities/order';
import { formatDistanceKm } from '@/entities/price';
import type { CourierHistoryOrder } from '@/shared/api';
import { SIDE_COLUMN_CLASS } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { Divider } from '@/shared/ui/divider';
import { Section } from '@/shared/ui/section';
import { HISTORY_ORDER_TEXTS } from '../config/texts';

type HistoryOrderParcelProps = {
  order: CourierHistoryOrder;
};

export function HistoryOrderParcel({ order }: HistoryOrderParcelProps) {
  return (
    <div
      className={`${SIDE_COLUMN_CLASS} flex flex-col gap-6 lg:gap-4 lg:rounded-xl lg:border lg:border-transparent lg:bg-surface lg:p-6 lg:shadow-md lg:dark:border-border`}
    >
      <Section title={HISTORY_ORDER_TEXTS.SECTION_PARCEL}>
        <ParcelFacts>
          <ParcelBasicFacts parcel={order.parcel} />
          <ParcelFact label={HISTORY_ORDER_TEXTS.DISTANCE}>
            {formatDistanceKm(order.distanceKm)}
          </ParcelFact>
        </ParcelFacts>
      </Section>
      <Divider />
      <OrderSupportEntry
        orderId={order.orderId}
        ticket={order.supportTicket}
        supportPath={APP_ROUTES.COURIER_SUPPORT}
        placement="center"
      />
    </div>
  );
}
