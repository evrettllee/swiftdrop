import { PackageIcon, PlusIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { OrderReviewDialog } from '@/features/order-review';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { useMinuteNow } from '@/shared/lib/clock';
import { APP_ROUTES } from '@/shared/routes';
import { LinkButton } from '@/shared/ui/button';
import { EmptyState, placePrimaryAction, usePrimaryActionPlace } from '@/shared/ui/empty-state';
import { PageTitle } from '@/shared/ui/page-title';
import { EMPTY_TAB_TEXTS, NO_ORDERS_TEXTS, NOT_FOUND_TEXTS, ORDERS_TEXTS } from '../config/texts';
import { useMyOrders } from '../model/useMyOrders';
import { OrdersBody } from './OrdersBody';

export function OrdersPage() {
  const orders = useMyOrders();
  const { query, tab, counts } = orders;
  const nowMs = useMinuteNow();
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const [reviewOrderId, setReviewOrderId] = useState<number | null>(null);
  const [dismissedAggregateRevision, setDismissedAggregateRevision] = useState<number | null>(null);

  const hasFilters = query.unrated || query.q !== null || query.from !== null || query.to !== null;
  const hasNoOrders = !hasFilters && counts.all === 0;
  const empty = hasFilters
    ? { ...NOT_FOUND_TEXTS, isSearch: true }
    : { ...EMPTY_TAB_TEXTS[tab], isSearch: false };
  const newOrderPlace = usePrimaryActionPlace({
    isLoading: !hasFilters && counts.all === null,
    isEmpty: hasNoOrders,
  });
  const newOrder = placePrimaryAction(
    <LinkButton
      to={APP_ROUTES.ORDER_NEW}
      icon={<PlusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
    >
      {ORDERS_TEXTS.NEW_ORDER}
    </LinkButton>,
    newOrderPlace,
  );

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <header className="flex items-center justify-between gap-6">
        <PageTitle>{ORDERS_TEXTS.PAGE_TITLE}</PageTitle>
        {newOrder.header === null ? null : <div className="hidden lg:block">{newOrder.header}</div>}
      </header>
      {hasNoOrders ? (
        <EmptyState icon={PackageIcon} {...NO_ORDERS_TEXTS}>
          {newOrder.empty}
        </EmptyState>
      ) : (
        <OrdersBody
          orders={orders}
          now={now}
          empty={empty}
          dismissedAggregateRevision={dismissedAggregateRevision}
          onDismissAggregate={setDismissedAggregateRevision}
          onRateOrder={setReviewOrderId}
        />
      )}
      <OrderReviewDialog
        orderId={reviewOrderId}
        onClose={() => setReviewOrderId(null)}
        onSubmitted={orders.refresh}
        onConflict={orders.refresh}
      />
    </div>
  );
}
