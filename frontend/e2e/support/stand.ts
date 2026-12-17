import { existsSync, readFileSync } from 'node:fs';
import type { BrowserContext } from '@playwright/test';
import { z } from 'zod';

export const STAND = {
  FRONTEND_PORT: 5174,
  BACKEND_PORT: 8081,
  COURIER_EMAIL: 'stand-courier@swiftdrop.test',
  COURIER_PASSWORD: 'Stand-Courier-2026',
  MANAGER_EMAIL: 'stand-manager@swiftdrop.test',
  MANAGER_PASSWORD: 'Stand-Manager-2026',
  ADMIN_EMAIL: 'stand-admin@swiftdrop.test',
  ADMIN_PASSWORD: 'Stand-Admin-2026',
  WEBHOOK_SECRET: 'whsec_swiftdrop_e2e_stand',
} as const;

export const STAND_FRONTEND_URL = `http://localhost:${STAND.FRONTEND_PORT}`;
export const STAND_BACKEND_URL = `http://localhost:${STAND.BACKEND_PORT}`;

export const ADMIN_STORAGE_STATE_PATH = 'playwright/.auth/admin-stand.json';
export const COURIER_STORAGE_STATE_PATH = 'playwright/.auth/courier-stand.json';
export const MANAGER_STORAGE_STATE_PATH = 'playwright/.auth/manager-stand.json';

const savedCookieSchema = z.object({
  name: z.string(),
  value: z.string(),
  domain: z.string(),
  path: z.string(),
  expires: z.number(),
  httpOnly: z.boolean(),
  secure: z.boolean(),
  sameSite: z.enum(['Strict', 'Lax', 'None']),
});

const savedStateSchema = z.object({ cookies: z.array(savedCookieSchema) });

export type SavedCookies = Parameters<BrowserContext['addCookies']>[0];

export function readSavedCookies(path: string): SavedCookies | null {
  if (!existsSync(path)) {
    return null;
  }

  return savedStateSchema.parse(JSON.parse(readFileSync(path, 'utf8'))).cookies;
}

export const STAND_ENV = {
  E2E_COURIER_EMAIL: STAND.COURIER_EMAIL,
  E2E_COURIER_PASSWORD: STAND.COURIER_PASSWORD,
  E2E_MANAGER_EMAIL: STAND.MANAGER_EMAIL,
  E2E_MANAGER_PASSWORD: STAND.MANAGER_PASSWORD,
  E2E_STRIPE_WEBHOOK_SECRET: STAND.WEBHOOK_SECRET,
} as const;
