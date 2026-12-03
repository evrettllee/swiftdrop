import { execFileSync } from 'node:child_process';

const BACKEND_DIR = '../backend';
const SCRIPT_TIMEOUT_MS = 120_000;

export const ZONE_REAL_EMAIL = 'zone-analytics-manager@swiftdrop.test';
export const ZONE_REAL_PASSWORD = 'Zone-Analytics-2026';
export const ZONE_REAL_PERIOD = { from: '2026-06-01', to: '2026-06-07' };
export const ZONE_EMPTY_PERIOD = { from: '2026-05-01', to: '2026-05-07' };

const FIXTURE_SCRIPT = `
require('./test/support/e2e-stand-env');
const { Pool } = require('pg');
const { drizzle } = require('drizzle-orm/node-postgres');
const { hash } = require('@node-rs/argon2');
const { and, asc, eq, inArray, like, sql } = require('drizzle-orm');
const schema = require('./src/database/schema');
const { DB_CASING } = require('./src/database/database.constants');
const TAG = 'zone-real-e2e';
const ZONE_NAMES = ['Зона Север E2E', 'Зона Юг E2E'];
const CLIENT_EMAIL = TAG + '-client@swiftdrop.test';
const MANAGER_EMAIL = process.env.ZONE_REAL_EMAIL;
const MANAGER_PASSWORD = process.env.ZONE_REAL_PASSWORD;

function makeOrder(base, extra) {
  return {
    clientId: base.clientId, tariffId: base.tariffId, pickupAddressId: base.addressId,
    deliveryAddressId: base.addressId, recipientName: TAG, recipientPhone: '+375291112233',
    distanceKm: 4.5, ...extra,
  };
}

async function seed(db) {
  const [roleManager] = await db.select().from(schema.roles).where(eq(schema.roles.name, 'manager'));
  const [roleClient] = await db.select().from(schema.roles).where(eq(schema.roles.name, 'client'));
  const [tariff] = await db.select().from(schema.tariffs).orderBy(asc(schema.tariffs.tariffId)).limit(1);
  const pw = await hash(MANAGER_PASSWORD);
  await db.insert(schema.users).values([
    { roleId: roleManager.roleId, firstName: 'Ольга', lastName: 'Зонова', email: MANAGER_EMAIL, passwordHash: pw, emailVerifiedAt: new Date() },
    { roleId: roleClient.roleId, firstName: 'Иван', lastName: 'Зонов', email: CLIENT_EMAIL, passwordHash: pw, emailVerifiedAt: new Date() },
  ]);
  const [manager] = await db.select().from(schema.users).where(eq(schema.users.email, MANAGER_EMAIL));
  const [client] = await db.select().from(schema.users).where(eq(schema.users.email, CLIENT_EMAIL));
  const poly = [[[27.5, 53.9], [27.6, 53.9], [27.6, 53.95], [27.5, 53.95], [27.5, 53.9]]];
  const [north, south] = await db.insert(schema.serviceZones).values(
    ZONE_NAMES.map((name) => ({ name, tariffId: tariff.tariffId, polygon: poly, isActive: true })),
  ).returning();
  const [addr] = await db.insert(schema.addresses).values({ userId: client.userId, city: 'Минск', street: TAG, house: '1', latitude: 53.9, longitude: 27.55 }).returning();
  const base = { clientId: client.userId, tariffId: tariff.tariffId, addressId: addr.addressId };
  const d = (iso) => new Date(iso);
  const inserted = await db.insert(schema.orders).values([
    makeOrder(base, { zoneId: north.zoneId, status: 'delivered', price: '12.50', createdAt: d('2026-05-31T21:00:00Z'), paidAt: d('2026-05-31T21:05:00Z'), finishedAt: d('2026-05-31T21:35:00Z'), promisedDeliveryAt: d('2026-05-31T21:40:00Z'), firstAssignedAt: d('2026-05-31T21:06:00Z'), firstAssignedAuto: true }),
    makeOrder(base, { zoneId: north.zoneId, status: 'delivered', price: '18.25', createdAt: d('2026-06-02T09:00:00Z'), paidAt: d('2026-06-02T09:05:00Z'), finishedAt: d('2026-06-02T09:50:00Z'), promisedDeliveryAt: d('2026-06-02T09:40:00Z'), firstAssignedAt: d('2026-06-02T09:08:00Z'), firstAssignedAuto: false }),
    makeOrder(base, { zoneId: north.zoneId, status: 'cancelled', price: '50.00', createdAt: d('2026-06-03T10:00:00Z'), paidAt: d('2026-06-03T10:01:00Z'), finishedAt: d('2026-06-03T10:15:00Z'), firstAssignedAt: d('2026-06-03T10:03:00Z'), firstAssignedAuto: false }),
    makeOrder(base, { zoneId: south.zoneId, status: 'delivered', price: '14.40', createdAt: d('2026-06-07T20:59:59Z'), paidAt: d('2026-06-07T20:10:00Z'), finishedAt: d('2026-06-07T20:30:00Z'), promisedDeliveryAt: null, firstAssignedAt: d('2026-06-07T20:11:00Z'), firstAssignedAuto: true }),
    makeOrder(base, { zoneId: south.zoneId, status: 'in_transit', price: '99.00', createdAt: d('2026-06-04T12:00:00Z'), paidAt: d('2026-06-04T12:01:00Z'), firstAssignedAt: d('2026-06-04T12:02:00Z'), firstAssignedAuto: true }),
    makeOrder(base, { zoneId: null, status: 'delivered', price: '15.00', createdAt: d('2026-06-05T10:00:00Z'), paidAt: d('2026-06-05T10:02:00Z'), finishedAt: d('2026-06-05T10:22:00Z'), promisedDeliveryAt: d('2026-06-05T10:30:00Z'), firstAssignedAt: d('2026-06-05T10:03:00Z'), firstAssignedAuto: true }),
    makeOrder(base, { zoneId: north.zoneId, status: 'delivered', price: '77.00', createdAt: d('2026-05-31T20:59:59Z'), paidAt: d('2026-05-31T20:40:00Z'), finishedAt: d('2026-05-31T20:55:00Z'), promisedDeliveryAt: d('2026-05-31T21:00:00Z'), firstAssignedAt: d('2026-05-31T20:41:00Z'), firstAssignedAuto: true }),
    makeOrder(base, { zoneId: north.zoneId, status: 'delivered', price: '88.00', createdAt: d('2026-06-07T21:00:00Z'), paidAt: d('2026-06-07T21:01:00Z'), finishedAt: d('2026-06-07T21:21:00Z'), promisedDeliveryAt: d('2026-06-07T21:30:00Z'), firstAssignedAt: d('2026-06-07T21:02:00Z'), firstAssignedAuto: true }),
  ]).returning();
  await db.insert(schema.payments).values(
    inserted.map((o, idx) => ({
      orderId: o.orderId, amount: o.price, amountUsd: o.price, exchangeRate: 1,
      status: idx === 2 || idx === 5 ? 'refunded' : 'paid',
      checkoutSessionId: TAG + '-' + o.orderId, paidAt: o.paidAt,
      refundedAt: idx === 2 || idx === 5 ? o.createdAt : null,
    })),
  );
  console.log(JSON.stringify({ northId: north.zoneId, southId: south.zoneId, managerId: manager.userId }));
}

async function cleanup(db) {
  const rows = await db.select({ orderId: schema.orders.orderId }).from(schema.orders).where(eq(schema.orders.recipientName, TAG));
  const ids = rows.map((r) => r.orderId);
  if (ids.length > 0) {
    await db.delete(schema.payments).where(inArray(schema.payments.orderId, ids));
    await db.delete(schema.orders).where(inArray(schema.orders.orderId, ids));
  }
  await db.delete(schema.addresses).where(eq(schema.addresses.street, TAG));
  await db.delete(schema.serviceZones).where(inArray(schema.serviceZones.name, ZONE_NAMES));
  const usersRows = await db.select({ userId: schema.users.userId }).from(schema.users).where(inArray(schema.users.email, [MANAGER_EMAIL, CLIENT_EMAIL]));
  const userIds = usersRows.map((u) => u.userId);
  if (userIds.length > 0) {
    await db.delete(schema.refreshTokens).where(inArray(schema.refreshTokens.userId, userIds));
    await db.delete(schema.users).where(inArray(schema.users.userId, userIds));
  }
}

(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle({ client: pool, schema, casing: DB_CASING });
  try {
    await cleanup(db);
    if (process.env.ACTION === 'seed') { await seed(db); }
  } finally { await pool.end(); }
})();
`;

export function runZoneFixtureAction(action: 'seed' | 'cleanup'): void {
  execFileSync(
    'node',
    [
      '-r',
      'tsconfig-paths/register',
      '-r',
      'ts-node/register/transpile-only',
      '-e',
      FIXTURE_SCRIPT,
    ],
    {
      cwd: BACKEND_DIR,
      env: { ...process.env, ACTION: action, ZONE_REAL_EMAIL, ZONE_REAL_PASSWORD },
      stdio: 'pipe',
      timeout: SCRIPT_TIMEOUT_MS,
    },
  );
}

export function parseXlsxZonesSheet(buffer: Buffer): unknown[][] {
  const script = `
    const ExcelJS = require('exceljs');
    const chunks = [];
    process.stdin.on('data', (c) => chunks.push(c));
    process.stdin.on('end', async () => {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.concat(chunks));
      const sheet = wb.getWorksheet('По зонам');
      const rows = [];
      sheet?.eachRow((r) => rows.push(Array.isArray(r.values) ? r.values.slice(1) : []));
      process.stdout.write(JSON.stringify(rows));
    });
  `;
  const stdout = execFileSync('node', ['-e', script], {
    cwd: BACKEND_DIR,
    input: buffer,
    timeout: SCRIPT_TIMEOUT_MS,
  });

  return JSON.parse(stdout.toString('utf8')) as unknown[][];
}
