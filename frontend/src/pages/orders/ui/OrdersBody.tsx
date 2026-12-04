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
import type { MyOrders } from '../model/useMyOrders';
import { AppliedFilters } from './AppliedFilters';
import { OrdersContent } from './OrdersContent';
import type { OrdersListEmpty } from './OrdersList';
import { OrdersToolbar } from './OrdersToolbar';
import { UnratedReminder } from './UnratedReminder';

function shouldResetUnrated(status: OrdersTab): boolean {
  return status === ORDER_STATUS_GROUP.ACTIVE || status === ORDER_STATUS_GROUP.CANCELLED;
}

type OrdersBodyProps = {
  orders: MyOrders;
  now: Date;
  empty: OrdersListEmpty;
  isReminderDismissed: boolean;
  onDismissReminder: () => void;
  onRateOrder: (orderId: number) => void;
};

export function OrdersBody({
  orders,
  now,
  empty,
  isReminderDismissed,
  onDismissReminder,
  onRateOrder,
}: OrdersBodyProps) {
  const { params, query, tab, counts } = orders;
  const tabs = ORDERS_TABS.map((id) => ({ id, label: ORDER_TAB_LABELS[id], count: counts[id] }));

  return (
    <>
      {!isReminderDismissed && !query.unrated && (counts.unratedAll ?? 0) > 0 ? (
        <UnratedReminder
          count={counts.unratedAll ?? 0}
          onShow={() => params.update({ unrated: true, status: null })}
          onDismiss={onDismissReminder}
        />
      ) : null}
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
