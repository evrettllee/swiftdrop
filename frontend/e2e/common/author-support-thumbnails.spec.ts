import { expect, type Page, test } from '@playwright/test';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { makeSamplePngBuffer } from '../support/chat-attachments';
import { stubAuthorSupport } from '../support/author-support';

async function measureTile(locator: ReturnType<Page['locator']>) {
  return locator.evaluate((el) => {
    const html = el as HTMLElement;
    return { width: html.offsetWidth, height: html.offsetHeight };
  });
}

async function measureDialogTiles(page: Page) {
  const dlg = page.getByRole('dialog', { name: 'Новое обращение' });
  const imgBox = await measureTile(dlg.locator('img').first());
  const addBox = await measureTile(dlg.getByRole('button', { name: 'Добавить фото' }));
  const overflows = await dlg.evaluate((el) => el.scrollWidth > el.clientWidth);

  return { imgBox, addBox, overflows };
}

test('should render 96x96 ticket thumbnails on desktop while keeping composer compact at 56x56', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await stubAuthorSupport(page, ROLE.CLIENT);
  await page.goto(APP_ROUTES.SUPPORT);
  const png = await makeSamplePngBuffer(page, 180, 140);

  await page.getByRole('button', { name: 'Новое обращение' }).click();
  const dlg = page.getByRole('dialog', { name: 'Новое обращение' });
  await dlg.locator('input[type="file"]').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: png },
    { name: 'b.png', mimeType: 'image/png', buffer: png },
  ]);

  const { imgBox, addBox, overflows } = await measureDialogTiles(page);
  expect(Math.round(imgBox?.width ?? 0)).toBe(96);
  expect(Math.round(imgBox?.height ?? 0)).toBe(96);
  expect(Math.round(addBox?.width ?? 0)).toBe(96);
  expect(Math.round(addBox?.height ?? 0)).toBe(96);
  expect(overflows).toBe(false);

  await dlg.getByRole('button', { name: 'Закрыть' }).click();
  await page.goto(`${APP_ROUTES.SUPPORT}/91`);
  await page.locator('input[type="file"]').setInputFiles([{ name: 'c.png', mimeType: 'image/png', buffer: png }]);
  const composerImg = await measureTile(
    page.getByRole('button', { name: 'Предпросмотр фото' }).locator('img').first(),
  );
  expect(composerImg.width).toBe(56);
  expect(composerImg.height).toBe(56);
});

test('should render 80x80 ticket thumbnails on mobile without overflow for courier', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await stubAuthorSupport(page, ROLE.COURIER);
  await page.goto(`${APP_ROUTES.COURIER_SUPPORT}?new=1`);
  const png = await makeSamplePngBuffer(page, 180, 140);
  const dlg = page.getByRole('dialog', { name: 'Новое обращение' });

  await dlg.locator('input[type="file"]').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: png },
    { name: 'b.png', mimeType: 'image/png', buffer: png },
  ]);
  const twoTiles = await measureDialogTiles(page);
  expect(Math.round(twoTiles.imgBox?.width ?? 0)).toBe(80);
  expect(Math.round(twoTiles.addBox?.width ?? 0)).toBe(80);
  expect(twoTiles.overflows).toBe(false);

  await dlg.locator('input[type="file"]').setInputFiles([{ name: 'c.png', mimeType: 'image/png', buffer: png }]);
  const docOverflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(docOverflows).toBe(false);
});
