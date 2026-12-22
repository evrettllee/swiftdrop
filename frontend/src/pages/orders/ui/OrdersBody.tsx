import { useEffect } from 'react';
import {
  clearStalePostDeliveryPrompt,
  dismissPostDeliveryPrompt,
  isPromptDismissed,
  usePostDeliveryPromptStore,
} from '@/features/order-review';
import { useAuthStore } from '@/shared/session';
import { TabPanel, Tabs } from '@/shared/ui/tabs';
import {
  ORDER_STATUS_GROUP,
  ORDERS_TAB,
  ORDERS_TABS,
  ORDERS_TABS_ID_PREFIX,
  type OrdersTab,
} from '../config/list';
import { ORDER_TAB_LABELS, ORDERS_TEXTS } from '../config/texts';
import { appliedFilters } from '../lib/applied-filters';
import { findStaleReviewedPromptOrderId, resolveOrdersReminder } from '../lib/orders-reminder';
import type { MyOrders } from '../model/useMyOrders';
import { AppliedFilters } from './AppliedFilters';
import { OrdersContent } from './OrdersContent';
import type { OrdersListEmpty } from './OrdersList';
import { OrdersToolbar } from './OrdersToolbar';
import { UnratedReminder } from './UnratedReminder';

function shouldResetUnrated(status: OrdersTab): boolean {
  return status === ORDER_STATUS_GROUP.ACTIVE || status === ORDER_STATUS_GROUP.CANCELLED;
}

function useOrdersReminder(orders: MyOrders, dismissedAggregateRevision: number | null) {
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const promptUserId = usePostDeliveryPromptStore((state) => state.userId);
  const promptOrderId = usePostDeliveryPromptStore((state) => state.orderId);
  const latestOrderId = usePostDeliveryPromptStore((state) => state.latestOrderId);
  const promptRevision = usePostDeliveryPromptStore((state) => state.revision);
  const visibleItems = orders.isDesktop ? orders.pages.items : orders.feed.items;
  const staleOrderId = findStaleReviewedPromptOrderId(
    userId,
    promptUserId,
    promptOrderId,
    visibleItems,
  );

  useEffect(() => {
    if (userId !== null && staleOrderId !== null)
      clearStalePostDeliveryPrompt(userId, staleOrderId);
  }, [userId, staleOrderId]);

  return {
    userId,
    promptRevision,
    reminder: resolveOrdersReminder({
      unratedCount: orders.counts.unratedAll ?? 0,
      isUnratedFilterActive: orders.query.unrated,
      userId,
      promptUserId,
      promptOrderId,
      latestOrderId,
      isOrderDismissed: isPromptDismissed,
      isAggregateDismissed: dismissedAggregateRevision === promptRevision,
      visibleItems,
    }),
  };
}

type OrdersBodyProps = {
  orders: MyOrders;
  now: Date;
  empty: OrdersListEmpty;
  dismissedAggregateRevision: number | null;
  onDismissAggregate: (revision: number) => void;
  onRateOrder: (orderId: number) => void;
};

export function OrdersBody({
  orders,
  now,
  empty,
  dismissedAggregateRevision,
  onDismissAggregate,
  onRateOrder,
}: OrdersBodyProps) {
  const { params, query, tab, counts } = orders;
  const { userId, promptRevision, reminder } = useOrdersReminder(
    orders,
    dismissedAggregateRevision,
  );
  const tabs = ORDERS_TABS.map((id) => ({ id, label: ORDER_TAB_LABELS[id], count: counts[id] }));

  return (
    <>
      {reminder.kind === 'none' ? null : (
        <UnratedReminder
          state={reminder}
          onRateOrder={onRateOrder}
          onDismissOrder={(orderId) => {
            if (userId !== null) dismissPostDeliveryPrompt(userId, orderId);
          }}
          onShow={() => params.update({ unrated: true, status: null })}
          onDismissAggregate={() => onDismissAggregate(promptRevision)}
        />
      )}
      <Tabs
        layout="fit"
        tabs={tabs}
        value={tab}
        onChange={(next) =>
          params.update({
            status: next === ORDERS_TAB.ALL ? null : next,
            ...(shouldResetUnrated(next) ? { unrated: false } : {}),
          })
        }
        label={ORDERS_TEXTS.TABS_LABEL}
        idPrefix={ORDERS_TABS_ID_PREFIX}
      />
      <OrdersToolbar
        query={query}
        now={now}
        isDesktop={orders.isDesktop}
        searchText={params.searchText}
        onSearchChange={params.setSearchText}
        onPeriodChange={({ from, to }) => params.update({ from, to })}
        onUnratedToggle={(next) =>
          params.update({
            unrated: next,
            ...(next && query.status !== null && shouldResetUnrated(query.status)
              ? { status: null }
              : {}),
          })
        }
        onSortChange={(sort) => params.update({ sort })}
      />
      <AppliedFilters
        filters={appliedFilters(params.values, now)}
        isShown={orders.isDesktop || orders.isEmpty}
        onChange={params.update}
      />
      {ORDERS_TABS.map((id) => (
        <TabPanel key={id} idPrefix={ORDERS_TABS_ID_PREFIX} id={id} activeId={tab}>
          <OrdersContent orders={orders} empty={empty} onRateOrder={onRateOrder} />
        </TabPanel>
      ))}
    </>
  );
}
