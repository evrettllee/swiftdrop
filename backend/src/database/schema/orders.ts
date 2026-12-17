import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  ORDER_FIELD_LENGTH,
  PERSON_FIELD_LENGTH,
} from '@/common/constants/field-lengths.constants';
import {
  COURIER_ACTIVE_ORDER_STATUSES,
  COURIER_HISTORY_STATUSES,
  ORDER_FINISHED_STATUSES,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS, ORDER_STATUS_VALUES } from '@/common/enums/order-status.enum';
import { sqlLiteralList } from '../sql-literal';
import { addresses } from './addresses';
import { courierProfiles } from './courier-profiles';
import { payments } from './payments';
import { serviceZones } from './service-zones';
import { tariffs } from './tariffs';
import { users } from './users';

function settledPaymentConstraints(settledPaymentId: AnyPgColumn, orderId: AnyPgColumn) {
  return [
    index('orders_settled_payment_id_idx')
      .on(settledPaymentId)
      .where(sql`${settledPaymentId} IS NOT NULL`),
    foreignKey({
      name: 'orders_settled_payment_fk',
      columns: [settledPaymentId, orderId],
      foreignColumns: [payments.paymentId, payments.orderId],
    }),
  ];
}

export const orderStatusEnum = pgEnum('order_status', ORDER_STATUS_VALUES);

export const orders = pgTable(
  'orders',
  {
    orderId: integer().primaryKey().generatedAlwaysAsIdentity(),
    clientId: integer()
      .notNull()
      .references(() => users.userId),
    courierId: integer().references(() => courierProfiles.courierProfileId),
    tariffId: integer()
      .notNull()
      .references(() => tariffs.tariffId),
    pickupAddressId: integer()
      .notNull()
      .references(() => addresses.addressId),
    deliveryAddressId: integer()
      .notNull()
      .references(() => addresses.addressId),
    status: orderStatusEnum().notNull().default(ORDER_STATUS.PENDING),
    recipientName: varchar({ length: ORDER_FIELD_LENGTH.RECIPIENT_NAME }).notNull(),
    recipientPhone: varchar({ length: PERSON_FIELD_LENGTH.PHONE }).notNull(),
    price: numeric({ precision: 10, scale: 2 }).notNull(),
    priceCoefficient: numeric({ precision: 4, scale: 2, mode: 'number' }).notNull().default(1),
    distanceKm: numeric({ precision: 8, scale: 2, mode: 'number' }).notNull(),
    // The time of the trip given when the order was placed, in minutes; it never changes, while the
    // arrival estimate moves estimatedDeliveryAt. Null for orders placed before it was kept.
    estimatedMinutes: integer(),
    estimatedDeliveryAt: timestamp({ withTimezone: true }),
    promisedDeliveryAt: timestamp({ withTimezone: true }),
    paidAt: timestamp({ withTimezone: true }),
    settledPaymentId: integer(),
    confirmedAt: timestamp({ withTimezone: true }),
    firstAssignedAt: timestamp({ withTimezone: true }),
    firstAssignedAuto: boolean(),
    zoneId: integer().references(() => serviceZones.zoneId),
    otpCode: varchar({ length: ORDER_FIELD_LENGTH.OTP_CODE }),
    // Wrong delivery codes in a row; entering is locked until otpLockedUntil after too many.
    otpFailedAttempts: smallint().notNull().default(0),
    otpLockedUntil: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp({ withTimezone: true }),
    statusChangedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    assignmentRound: smallint().notNull().default(1),
  },
  (table) => [
    index('orders_client_created_at_idx').on(
      table.clientId,
      table.createdAt.desc().nullsFirst(),
      table.orderId.desc().nullsFirst(),
    ),
    index('orders_courier_created_at_idx').on(
      table.courierId,
      table.createdAt.desc().nullsFirst(),
      table.orderId.desc().nullsFirst(),
    ),
    index('orders_courier_finished_at_idx')
      .on(table.courierId, table.finishedAt.desc().nullsFirst(), table.orderId.desc().nullsFirst())
      .where(sql`${table.status} IN (${sqlLiteralList(COURIER_HISTORY_STATUSES)})`),
    index('orders_created_at_idx').on(
      table.createdAt.desc().nullsFirst(),
      table.orderId.desc().nullsFirst(),
    ),
    index('orders_status_finished_at_idx').on(table.status, table.finishedAt),
    index('orders_first_assigned_at_idx').on(table.firstAssignedAt),
    index('orders_status_created_at_idx').on(
      table.status,
      table.createdAt.desc().nullsFirst(),
      table.orderId.desc().nullsFirst(),
    ),
    index('orders_recipient_name_trgm_idx').using('gin', table.recipientName.op('gin_trgm_ops')),
    index('orders_recipient_phone_idx').on(table.recipientPhone),
    index('orders_status_changed_at_idx').on(table.status, table.statusChangedAt, table.orderId),
    index('orders_paid_expiration_idx')
      .on(table.status, table.paidAt, table.orderId)
      .where(sql`${table.courierId} IS NULL AND ${table.paidAt} IS NOT NULL`),
    ...settledPaymentConstraints(table.settledPaymentId, table.orderId),
    // A courier carries at most one order at a time, even when two offers are accepted at once.
    uniqueIndex('orders_one_active_per_courier_uidx')
      .on(table.courierId)
      .where(sql`${table.status} IN (${sqlLiteralList(COURIER_ACTIVE_ORDER_STATUSES)})`),
    check('orders_otp_code_check', sql`${table.otpCode} ~ '^[0-9]{4}$'`),
    check('orders_otp_failed_attempts_check', sql`${table.otpFailedAttempts} >= 0`),
    check('orders_estimated_minutes_check', sql`${table.estimatedMinutes} >= 0`),
    check('orders_assignment_round_check', sql`${table.assignmentRound} >= 1`),
    check(
      'orders_first_assignment_check',
      sql`(${table.firstAssignedAt} IS NULL) = (${table.firstAssignedAuto} IS NULL)`,
    ),
    check(
      'orders_finished_at_check',
      sql`${table.status} NOT IN (${sqlLiteralList(ORDER_FINISHED_STATUSES)}) OR ${table.finishedAt} IS NOT NULL`,
    ),
  ],
);
