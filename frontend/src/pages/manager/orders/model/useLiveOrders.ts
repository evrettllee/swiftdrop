import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import type { OrderStatus } from '@/shared/api';
import {
  onTypedSocketEvent,
  SOCKET_EVENTS,
  STAFF_ORDER_EVENT_KIND,
  type TypedSocketEvent,
  useSocketEventBatch,
  useSocketReconnect,
} from '@/shared/realtime';
import { ORDERS_TAB, type OrdersTab } from '../config/list';
import { isInTab } from './orders-view';

const ORDER_EVENTS: readonly TypedSocketEvent[] = [SOCKET_EVENTS.STAFF_ORDER];

type LiveOrdersOptions = {
  tab: OrdersTab;
  listKey: string;
  isAuto: boolean;
  onListChange: () => void;
  onCountsChange: () => void;
};

type NewOrders = {
  listKey: string;
  count: number;
};

export function useLiveOrders({
  tab,
  listKey,
  isAuto,
  onListChange,
  onCountsChange,
}: LiveOrdersOptions) {
  const [newOrders, setNewOrders] = useState<NewOrders>({ listKey, count: 0 });
  const countNew = useEffectEvent((kind: string, status: OrderStatus) => {
    const shouldNotify =
      kind === STAFF_ORDER_EVENT_KIND.CREATED ||
      (tab === ORDERS_TAB.ATTENTION && kind === STAFF_ORDER_EVENT_KIND.STATUS);

    if (!isAuto && shouldNotify && isInTab(tab, status)) {
      setNewOrders((previous) => ({
        listKey,
        count: previous.listKey === listKey ? previous.count + 1 : 1,
      }));
    }
  });

  useEffect(
    () =>
      onTypedSocketEvent(SOCKET_EVENTS.STAFF_ORDER, (payload) => {
        countNew(payload.kind, payload.status);
      }),
    [],
  );

  const syncNow = () => {
    onCountsChange();
    if (isAuto) {
      onListChange();
    }
  };

  useSocketEventBatch(ORDER_EVENTS, syncNow);
  useSocketReconnect(syncNow);

  const clearNew = useCallback(() => setNewOrders({ listKey, count: 0 }), [listKey]);

  return {
    newCount: !isAuto && newOrders.listKey === listKey ? newOrders.count : 0,
    clearNew,
  };
}
