import { expect, type Page, test } from '@playwright/test';
import { ADMIN_USERS_API_PATHS } from '../../src/pages/admin/users/api/paths';
import { ADMIN_USERS_TEXTS } from '../../src/pages/admin/users/config/texts';
import { MANAGER_ORDERS_TEXTS } from '../../src/pages/manager/orders/config/texts';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { openAsAdmin } from '../support/admin/admin';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import { stubManagerOrders } from '../support/manager/manager-orders';
import { stubSupport, SUPPORT_PATH } from '../support/manager/manager-support';
import { buildSampleItemsForRole, setupNotificationsStub } from '../support/notifications';
import { expectNoOverflow } from '../support/set-password';

const VIEWPORT_NARROW = { width: 320, height: 640 };
const VIEWPORT_MOBILE = { width: 375, height: 844 };
const VIEWPORT_TABLET = { width: 768, height: 900 };
const VIEWPORT_LG = { width: 1024, height: 768 };
const VIEWPORT_XL = { width: 1440, height: 900 };

async function expectShellContained(page: Page): Promise<void> {
  await expectNoOverflow(page);
  const metrics = await page.evaluate(() => {
    const main = document.querySelector('main');

    return {
      bodyOverflow: document.body.scrollWidth - document.documentElement.clientWidth,
      mainOverflow: main ? main.scrollWidth - main.clientWidth : 0,
    };
  });
  expect(metrics.bodyOverflow).toBeLessThanOrEqual(0);
  expect(metrics.mainOverflow).toBeLessThanOrEqual(0);
}

test('should keep manager orders page contained at 1024px and 1440px while allowing local table and tab scroll', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORT_LG);
  await stubManagerOrders(page);
  await page.goto(APP_ROUTES.MANAGER_ORDERS);

  const table = page.getByRole('table', { name: MANAGER_ORDERS_TEXTS.TABLE_LABEL });
  const tabs = page.getByRole('tablist', { name: MANAGER_ORDERS_TEXTS.TABS_LABEL });
  await expect(table).toBeVisible();
  await expect(tabs).toBeVisible();

  await expectShellContained(page);
  const localScroll = await page.evaluate(() => {
    const tableWrap = document.querySelector('table')?.parentElement;
    const tablist = document.querySelector('[role="tablist"]');

    return {
      tableWrapCanScroll: tableWrap ? tableWrap.scrollWidth > tableWrap.clientWidth : false,
      tablistCanScroll: tablist ? tablist.scrollWidth > tablist.clientWidth : false,
    };
  });
  expect(localScroll.tableWrapCanScroll).toBe(true);
  expect(localScroll.tablistCanScroll).toBe(true);

  await page.locator('aside').getByRole('button', { name: 'Свернуть меню' }).click();
  await expectShellContained(page);

  await page.setViewportSize(VIEWPORT_XL);
  await expectShellContained(page);
});

test('should keep support split view side-by-side at 1024px and 1440px and preserve draft across tablet resize', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORT_LG);
  await stubSupport(page);
  await page.goto(`${SUPPORT_PATH}?ticket=91`);

  const queue = page.getByRole('list', { name: 'Очередь обращений' });
  const composer = page.getByRole('textbox', { name: 'Ответ клиенту' });
  await expect(queue).toBeVisible();
  await expect(composer).toBeVisible();
  await expectShellContained(page);

  await page.setViewportSize(VIEWPORT_XL);
  const queueBox = await queue.boundingBox();
  const panelBox = await page.getByRole('region', { name: 'Обращение' }).boundingBox();
  const composerBox = await composer.boundingBox();
  expect(panelBox?.x ?? 0).toBeGreaterThanOrEqual((queueBox?.x ?? 0) + (queueBox?.width ?? 0));
  expect((composerBox?.y ?? 0) + (composerBox?.height ?? 0)).toBeLessThanOrEqual(
    VIEWPORT_XL.height,
  );

  await composer.fill('Черновик');
  await page.setViewportSize(VIEWPORT_TABLET);
  await expect(page.getByRole('button', { name: 'К обращениям' })).toBeVisible();
  await expect(composer).toHaveValue('Черновик');

  await page.setViewportSize(VIEWPORT_XL);
  await expect(composer).toHaveValue('Черновик');
  await expectShellContained(page);
});

test('should keep admin users layout within viewport across 1024px, 375px and 320px transitions', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORT_LG);
  await openAsAdmin(page);
  await page.route(`**${API_BASE_PATH}${ADMIN_USERS_API_PATHS.COUNTS}**`, (route) =>
    route.fulfill({ json: { client: 5000, courier: 300, manager: 5 } }),
  );
  await page.route(`**${API_BASE_PATH}${ADMIN_USERS_API_PATHS.USERS}?**`, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            userId: 101,
            firstName: 'Екатерина',
            lastName: 'Константинопольская',
            email: 'ekaterina.konstantinopolskaya.very.long@swiftdrop.test',
            phone: '+375290001122',
            status: 'active',
            createdAt: '2026-08-23T09:00:00.000Z',
            lastLoginAt: '2026-12-01T10:00:00.000Z',
            ordersCount: 11,
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        until: null,
      },
    }),
  );

  await page.goto(APP_ROUTES.ADMIN_USERS);
  await expect(page.getByRole('table', { name: ADMIN_USERS_TEXTS.TABLE_LABEL })).toBeVisible();
  await expectShellContained(page);

  await page.setViewportSize(VIEWPORT_MOBILE);
  await expect(page.getByRole('button', { name: ADMIN_USERS_TEXTS.ADD_STAFF_SHORT })).toBeVisible();
  await expectShellContained(page);

  await page.setViewportSize(VIEWPORT_NARROW);
  await expect(page.getByRole('button', { name: ADMIN_USERS_TEXTS.ADD_STAFF_SHORT })).toBeVisible();
  await expectShellContained(page);

  await page.setViewportSize(VIEWPORT_LG);
  await expect(page.getByRole('table', { name: ADMIN_USERS_TEXTS.TABLE_LABEL })).toBeVisible();
  await expectShellContained(page);
});

test('should keep courier mobile header and notification badge inside 320px viewport', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORT_NARROW);
  await openRoleCabinet(page, ROLE.COURIER);
  await setupNotificationsStub(page, ROLE.COURIER, buildSampleItemsForRole(ROLE.COURIER));
  await page.goto(APP_ROUTES.COURIER_WORK);

  await expect(page.locator('header').getByRole('status')).toBeVisible();
  await expectShellContained(page);
});
