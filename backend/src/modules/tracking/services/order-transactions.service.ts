import { Inject, Injectable } from '@nestjs/common';
import {
  type OrderCourierChanged,
  type OrderStatusChange,
  type OrderTransaction,
  runOrderTransaction,
} from '@/common/database/order-status-transition';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { attachOrderTransactionContext } from '../utils/order-transaction-context';
import { OrderEtaService } from './order-eta.service';
import { OrderEventsService } from './order-events.service';
import { OrderNotificationsService } from './order-notifications.service';

// The transaction for work that changes the status of an order: the changes reach the order rooms
// and the arrival estimate once it commits, never before and never after a rollback.
@Injectable()
export class OrderTransactionsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly events: OrderEventsService,
    private readonly eta: OrderEtaService,
    private readonly notifications: OrderNotificationsService,
  ) {}

  run<T>(work: (orderTx: OrderTransaction) => Promise<T>): Promise<T> {
    let pendingNotifications: PublishedNotification[] = [];

    return runOrderTransaction(
      this.db,
      async (orderTx) => {
        attachOrderTransactionContext(orderTx);
        const result = await work(orderTx);
        pendingNotifications = await this.notifications.recordFromTransaction(orderTx);

        return result;
      },
      (changes, courierChanges) => this.publish(changes, courierChanges, pendingNotifications),
    );
  }

  // The status first: the client sees the new stage before its estimate.
  private publish(
    changes: readonly OrderStatusChange[],
    courierChanges: readonly OrderCourierChanged[],
    pendingNotifications: readonly PublishedNotification[],
  ): void {
    this.events.publishStatusChanges(changes);
    this.events.publishCourierChanges(courierChanges);
    this.eta.onStatusChanges(changes);
    this.eta.onCourierChanges(courierChanges);
    this.notifications.publish(pendingNotifications);
  }
}
