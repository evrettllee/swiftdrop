import { expect, test } from '@playwright/test';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { ADMIN_USERS_API_PATHS } from '../../src/pages/admin/users/api/paths';
import { openAsAdmin } from '../support/admin/admin';
import { stubCouriersMap, MAP_PATH } from '../support/manager/manager-map';
import { buildOrder, stubManagerOrders } from '../support/manager/manager-orders';
import { stubSupport, SUPPORT_PATH } from '../support/manager/manager-support';

const LONG_CLIENT_NAME = 'Екатерина Александровна Константинопольская-Дзержинская';
const LONG_STREET_FROM = 'проспект Независимости, жилой квартал Восточный Маяк, корпус 14';
const LONG_STREET_TO = 'улица Петра Мстиславца, административно-деловой комплекс Северный';
const LONG_EMAIL = 'very.long.department.address.for.courier.logistics@swiftdrop-example.by';
const LONG_USER_FIRST = 'Александрина';
const LONG_USER_LAST = 'Константинопольская-Светловская';
const LONG_TITLE = 'Очень длинное название обращения клиента про задержку курьера у бизнес-центра';
const LONG_PREVIEW =
  'Добрый день, курьер уже пятнадцать минут не может найти вход со стороны внутреннего двора';

test('should show tooltip for truncated manager orders route without native title and skip short text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await stubManagerOrders(page);
  await page.route(/\/api\/manager\/orders(\?.*)?$/, (route) => {
    const order = buildOrder(0);
    return route.fulfill({
      json: {
        items: [
          {
            ...order,
            client: { ...order.client, name: LONG_CLIENT_NAME },
            route: {
              from: { street: LONG_STREET_FROM, house: '5' },
              to: { street: LONG_STREET_TO, house: '21' },
            },
          },
          buildOrder(1),
        ],
        total: 2,
        page: 1,
        limit: 20,
        until: order.id,
      },
    });
  });

  await page.goto('/manager/orders');
  const routeText = page.getByText(`${LONG_STREET_FROM}, 5`, { exact: true });
  await expect(routeText).toBeVisible();
  await expect(routeText).not.toHaveAttribute('title', /.+/);

  await routeText.hover();
  await expect(page.getByRole('tooltip')).toHaveText(`${LONG_STREET_FROM}, 5`);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  const shortClient = page.getByText('Ирина Лис 1', { exact: true });
  await shortClient.hover();
  await page.waitForTimeout(450);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
});

test('should show tooltip for truncated admin user email and sidebar long name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAsAdmin(page);
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({
      json: {
        userId: 990007,
        firstName: LONG_USER_FIRST,
        lastName: LONG_USER_LAST,
        email: LONG_EMAIL,
        phone: null,
        role: 'admin',
        emailVerified: true,
        avatarUrl: null,
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${ADMIN_USERS_API_PATHS.USERS}**`, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            userId: 101,
            firstName: LONG_USER_FIRST,
            lastName: LONG_USER_LAST,
            email: LONG_EMAIL,
            phone: '+375291112233',
            status: 'active',
            ordersCount: 4,
            createdAt: '2026-10-01T10:00:00.000Z',
            lastLoginAt: null,
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        until: 101,
      },
    }),
  );

  await page.goto('/admin/users');
  const email = page.getByText(LONG_EMAIL, { exact: true });
  await expect(email).toBeVisible();
  await email.hover();
  await expect(page.getByRole('tooltip')).toHaveText(LONG_EMAIL);
  await page.mouse.move(640, 400);
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  const sidebarName = page
    .getByRole('complementary')
    .getByText(`${LONG_USER_FIRST} ${LONG_USER_LAST}`);
  await expect(sidebarName).toBeVisible();
  await sidebarName.hover();
  await expect(page.getByRole('tooltip')).toHaveText(`${LONG_USER_FIRST} ${LONG_USER_LAST}`);
});

test('should show tooltip for truncated support ticket row', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const supportStub = await stubSupport(page);
  supportStub.tickets = supportStub.tickets.map((ticket, index) =>
    index === 0
      ? {
          ...ticket,
          title: LONG_TITLE,
          lastMessage: { text: LONG_PREVIEW, attachmentCount: 0, fromStaff: false },
        }
      : ticket,
  );
  await page.goto(SUPPORT_PATH);
  const title = page.getByText(LONG_TITLE, { exact: true });
  await expect(title).toBeVisible();
  await title.hover();
  await expect(page.getByRole('tooltip')).toHaveText(LONG_TITLE);
});

test('should show tooltip for truncated map courier panel name', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const mapStub = await stubCouriersMap(page);
  mapStub.items = mapStub.items.map((item, index) =>
    index === 0 ? { ...item, name: LONG_CLIENT_NAME } : item,
  );
  await page.goto(MAP_PATH);
  const courierName = page.getByText(LONG_CLIENT_NAME, { exact: true }).first();
  await expect(courierName).toBeVisible();
  await courierName.hover();
  await expect(page.getByRole('tooltip')).toHaveText(LONG_CLIENT_NAME);
});
