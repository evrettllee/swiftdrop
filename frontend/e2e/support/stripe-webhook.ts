import { execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { type APIRequestContext, expect } from '@playwright/test';
import { z } from 'zod';
import { PAYMENTS_API_PATHS } from '../../src/shared/api/endpoints/payment';
import { API_BASE_PATH } from '../../src/shared/api/request-config';

const WEBHOOK_URL = `${API_BASE_PATH}${PAYMENTS_API_PATHS.PAYMENTS}/webhook`;
const SIGNATURE_HEADER = 'stripe-signature';
const MS_PER_SECOND = 1000;
const WEBHOOK_SECRET = process.env.E2E_STRIPE_WEBHOOK_SECRET ?? '';
const BACKEND_DIR = '../backend';
const DB_QUERY_TIMEOUT_MS = 30_000;
const MINOR_UNITS_PER_MAJOR = 100;
const PAYMENT_CURRENCY = 'usd';
const WEBHOOK_ACCEPTED_STATUS = 200;

const paymentAmountUsdSchema = z
  .string()
  .trim()
  .regex(/^\d+\.\d{2}$/);

const READ_PAYMENT_AMOUNT_SCRIPT = `
require('./test/support/e2e-stand-env');
const { Pool } = require('pg');

(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const result = await pool.query(
      'SELECT amount_usd FROM payments WHERE order_id = $1 AND checkout_session_id = $2 LIMIT 1',
      [Number(process.env.E2E_ORDER_ID), process.env.E2E_SESSION_ID],
    );
    if (result.rows.length !== 1) {
      throw new Error('Authoritative payment record not found');
    }
    process.stdout.write(String(result.rows[0].amount_usd));
  } finally {
    await pool.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
`;

export function hasWebhookSecret(): boolean {
  return WEBHOOK_SECRET !== '';
}

function parseUsdMinorAmount(amountUsdText: string): number {
  const validated = paymentAmountUsdSchema.parse(amountUsdText);
  const [major, minor] = validated.split('.');

  return Number(major) * MINOR_UNITS_PER_MAJOR + Number(minor);
}

function readAuthoritativePaymentMinor(orderId: number, sessionId: string): number {
  const rawAmountUsd = execFileSync(
    'node',
    [
      '-r',
      'tsconfig-paths/register',
      '-r',
      'ts-node/register/transpile-only',
      '-e',
      READ_PAYMENT_AMOUNT_SCRIPT,
    ],
    {
      cwd: BACKEND_DIR,
      env: {
        ...process.env,
        E2E_ORDER_ID: String(orderId),
        E2E_SESSION_ID: sessionId,
      },
      encoding: 'utf8',
      timeout: DB_QUERY_TIMEOUT_MS,
    },
  );

  return parseUsdMinorAmount(rawAmountUsd);
}

function buildPaidEvent(orderId: number, sessionId: string, amountTotalMinor: number): string {
  return JSON.stringify({
    id: `evt_e2e_${randomUUID()}`,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: sessionId,
        object: 'checkout.session',
        status: 'complete',
        payment_status: 'paid',
        payment_intent: `pi_e2e_${randomUUID()}`,
        amount_total: amountTotalMinor,
        currency: PAYMENT_CURRENCY,
        metadata: { orderId: String(orderId) },
      },
    },
  });
}

function sign(body: string): string {
  const timestamp = Math.floor(Date.now() / MS_PER_SECOND);
  const signature = createHmac('sha256', WEBHOOK_SECRET)
    .update(`${timestamp}.${body}`)
    .digest('hex');

  return `t=${timestamp},v1=${signature}`;
}

export async function payOrder(
  request: APIRequestContext,
  orderId: number,
  sessionId: string,
): Promise<void> {
  const amountTotalMinor = readAuthoritativePaymentMinor(orderId, sessionId);
  const body = buildPaidEvent(orderId, sessionId, amountTotalMinor);
  const response = await request.post(WEBHOOK_URL, {
    headers: { 'content-type': 'application/json', [SIGNATURE_HEADER]: sign(body) },
    data: body,
  });

  expect(response.status(), 'The webhook of the backend accepted the payment').toBe(
    WEBHOOK_ACCEPTED_STATUS,
  );
}
