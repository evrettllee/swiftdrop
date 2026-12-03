import type { Page } from '@playwright/test';
import {
  ROLE_CONFIGURABLE_CATEGORIES,
  USER_SETTINGS_API_PATHS,
} from '../../src/entities/user-setting';
import { ACCOUNT_SECTION_ROUTES } from '../../src/shared/routes';
import { API_BASE_PATH, HTTP_METHOD, HTTP_STATUS } from '../../src/shared/api/request-config';
import type { Role } from '../../src/shared/session/auth-user';

export type StubSettingsController = {
  state: { notifications: Record<string, boolean>; soundEnabled: boolean };
  failNextPatch: boolean;
  patchCalls: number;
};

export function buildDefaultRoleSettings(role: Role): {
  notifications: Record<string, boolean>;
  soundEnabled: boolean;
} {
  const notifications: Record<string, boolean> = { security: true };
  for (const category of ROLE_CONFIGURABLE_CATEGORIES[role]) {
    notifications[category] = true;
  }

  return { notifications, soundEnabled: true };
}

export async function stubRoleSettings(page: Page, role: Role): Promise<StubSettingsController> {
  const controller: StubSettingsController = {
    state: buildDefaultRoleSettings(role),
    failNextPatch: false,
    patchCalls: 0,
  };

  await page.route(`**${API_BASE_PATH}${USER_SETTINGS_API_PATHS.ROOT}`, async (route) => {
    const method = route.request().method();
    if (method === HTTP_METHOD.GET) {
      await route.fulfill({ json: controller.state });
      return;
    }
    if (method === HTTP_METHOD.PATCH) {
      controller.patchCalls += 1;
      if (controller.failNextPatch) {
        controller.failNextPatch = false;
        await route.fulfill({
          status: HTTP_STATUS.SERVICE_UNAVAILABLE,
          json: { message: 'Сервис настроек временно недоступен' },
        });
        return;
      }
      const body = route.request().postDataJSON() as {
        notifications?: Record<string, boolean>;
        soundEnabled?: boolean;
      };
      controller.state = {
        notifications: {
          ...controller.state.notifications,
          ...(body.notifications ?? {}),
          security: true,
        },
        soundEnabled: body.soundEnabled ?? controller.state.soundEnabled,
      };
      await route.fulfill({ json: controller.state });
      return;
    }
    await route.fallback();
  });

  return controller;
}

export const ALL_CATEGORY_LABELS = [
  'Заказы и доставки',
  'Оплата и возвраты',
  'Сообщения в чате',
  'Поддержка',
  'Отзывы и рейтинг',
  'Операционные события',
] as const;

export const EXPECTED_ROLE_LABELS: Record<Role, readonly string[]> = {
  client: ['Заказы и доставки', 'Оплата и возвраты', 'Сообщения в чате', 'Поддержка'],
  courier: ['Заказы и доставки', 'Сообщения в чате', 'Поддержка', 'Отзывы и рейтинг'],
  manager: ['Заказы и доставки', 'Поддержка', 'Операционные события'],
  admin: [],
};

export function settingsPathForRole(role: Role): string {
  return ACCOUNT_SECTION_ROUTES[role].settingsTo;
}

export function profilePathForRole(role: Role): string {
  return ACCOUNT_SECTION_ROUTES[role].profileTo;
}
