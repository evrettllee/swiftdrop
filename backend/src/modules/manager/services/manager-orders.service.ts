import { Inject, Injectable } from '@nestjs/common';
import { and, eq, max, type SQL } from 'drizzle-orm';
import { type ListFetch, mapPageItems, paginate } from '@/common/database/paginate';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { courierProfiles, orders, packages } from '@/database/schema';
import { PAYMENT_STATE } from '../constants/manager-orders.constants';
import type { ManagerOrdersDto } from '../dto/manager-orders.dto';
import { toManagerOrderListItem } from '../mappers/manager-order.mapper';
import type { ManagerOrdersPage } from '../types/manager-orders.types';
import {
  managerOrderConditions,
  paymentStateSql,
  statusGroupsCondition,
} from '../utils/manager-order-conditions';
import {
  findSettledPaymentsByOrderIds,
  type SettledPaymentRow,
} from '../utils/manager-order-related-queries';
import { countManagerOrders } from '../utils/manager-orders-count';
import {
  createManagerOrderAliases,
  MANAGER_ORDERS_SORT,
  managerOrderCustomOrderBy,
  type ManagerOrderSortAliases,
  needsManagerOrderSortJoins,
} from '../utils/manager-orders-sort';
import { isConfirmPaymentBlocked } from '../utils/order-detail-payment';

const PAGE_ALIAS = 'page';

@Injectable()
export class ManagerOrdersService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async list(query: ManagerOrdersDto): Promise<ManagerOrdersPage> {
    const aliases = createManagerOrderAliases();
    const withJoins = needsManagerOrderSortJoins(query.sort.key);
    const page = await paginate(query, {
      whitelist: MANAGER_ORDERS_SORT.whitelist,
      idColumn: orders.orderId,
      where: and(
        statusGroupsCondition(query.status),
        managerOrderConditions(this.db, query.filters),
      ),
      orderBy: managerOrderCustomOrderBy(query.sort, aliases),
      fetch: (options) => this.fetch(options, aliases, withJoins),
      count: (where) => countManagerOrders(this.db, where),
      maxId: (where) => this.maxId(where),
      idOf: (row) => row.orderId,
    });

    const now = new Date();
    const paymentsByOrder = await this.loadAwaitingConfirmationPayments(page.items);

    return mapPageItems(page, ({ sortValue: _sortValue, settledPaymentId, ...row }) =>
      toManagerOrderListItem(
        {
          ...row,
          confirmBlocked:
            row.status === ORDER_STATUS.AWAITING_CONFIRMATION
              ? isConfirmPaymentBlocked(
                  paymentsByOrder.get(row.orderId) ?? [],
                  settledPaymentId,
                  row.paidAt,
                )
              : row.paymentState !== PAYMENT_STATE.PAID,
        },
        now,
      ),
    );
  }

  private async loadAwaitingConfirmationPayments(
    items: readonly { orderId: number; status: string }[],
  ): Promise<Map<number, SettledPaymentRow[]>> {
    const orderIds = items
      .filter((item) => item.status === ORDER_STATUS.AWAITING_CONFIRMATION)
      .map((item) => item.orderId);
    const rows = await findSettledPaymentsByOrderIds(this.db, orderIds);
    const grouped = new Map<number, SettledPaymentRow[]>();

    for (const { orderId, ...payment } of rows) {
      const list = grouped.get(orderId) ?? [];
      list.push(payment);
      grouped.set(orderId, list);
    }

    return grouped;
  }

  private buildPageSubquery(
    { where, orderBy, limit, offset }: ListFetch,
    aliases: ManagerOrderSortAliases,
    withJoins: boolean,
  ) {
    const base = this.db.select({ pageOrderId: orders.orderId }).from(orders);
    const joined = withJoins
      ? base
          .innerJoin(aliases.client, eq(aliases.client.userId, orders.clientId))
          .innerJoin(aliases.pickup, eq(aliases.pickup.addressId, orders.pickupAddressId))
          .innerJoin(aliases.delivery, eq(aliases.delivery.addressId, orders.deliveryAddressId))
          .leftJoin(courierProfiles, eq(courierProfiles.courierProfileId, orders.courierId))
          .leftJoin(aliases.courierUser, eq(aliases.courierUser.userId, courierProfiles.userId))
      : base;

    return joined
      .where(where)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset)
      .as(PAGE_ALIAS);
  }

  private fetch(options: ListFetch, aliases: ManagerOrderSortAliases, withJoins: boolean) {
    const page = this.buildPageSubquery(options, aliases, withJoins);

    return this.db
      .select({
        orderId: orders.orderId,
        createdAt: orders.createdAt,
        paidAt: orders.paidAt,
        settledPaymentId: orders.settledPaymentId,
        confirmedAt: orders.confirmedAt,
        status: orders.status,
        statusChangedAt: orders.statusChangedAt,
        price: orders.price,
        client: {
          firstName: aliases.client.firstName,
          lastName: aliases.client.lastName,
          phone: aliases.client.phone,
        },
        pickup: { street: aliases.pickup.street, house: aliases.pickup.house },
        delivery: { street: aliases.delivery.street, house: aliases.delivery.house },
        courierId: orders.courierId,
        courier: {
          firstName: aliases.courierUser.firstName,
          lastName: aliases.courierUser.lastName,
        },
        fragile: packages.isFragile,
        paymentState: paymentStateSql(),
        sortValue: options.sortValue,
      })
      .from(page)
      .innerJoin(orders, eq(orders.orderId, page.pageOrderId))
      .innerJoin(packages, eq(packages.orderId, orders.orderId))
      .innerJoin(aliases.client, eq(aliases.client.userId, orders.clientId))
      .innerJoin(aliases.pickup, eq(aliases.pickup.addressId, orders.pickupAddressId))
      .innerJoin(aliases.delivery, eq(aliases.delivery.addressId, orders.deliveryAddressId))
      .leftJoin(courierProfiles, eq(courierProfiles.courierProfileId, orders.courierId))
      .leftJoin(aliases.courierUser, eq(aliases.courierUser.userId, courierProfiles.userId))
      .orderBy(...options.orderBy);
  }

  private async maxId(where: SQL | undefined): Promise<number | null> {
    const [row] = await this.db
      .select({ maxId: max(orders.orderId) })
      .from(orders)
      .where(where);

    return row?.maxId ?? null;
  }
}
