import { expect, type Locator, type Page } from '@playwright/test';
import { stubZones, type ZonesStub } from './manager-zones';

const LIST_URL = /\/api\/manager\/zones$/;

export const NEW_ZONE_PATH = '/manager/zones/new';
export const CREATED_ZONE_ID = 9;
export const VERTEX_MARKER_SELECTOR = '.marker-icon:not(.marker-icon-middle)';
export const DRAFT_PATH_SELECTOR = 'path.map-zone--draft';

export type DrawStub = {
  zones: ZonesStub;
  posts: Record<string, unknown>[];
  failure: { status: number; json: object } | null;
};

export async function stubZoneDraw(page: Page): Promise<DrawStub> {
  const zones = await stubZones(page);
  const stub: DrawStub = { zones, posts: [], failure: null };

  await page.route(LIST_URL, (route) => {
    if (route.request().method() !== 'POST') {
      return route.fallback();
    }

    const body = route.request().postDataJSON() as Record<string, unknown>;
    stub.posts.push(body);

    return stub.failure === null
      ? route.fulfill({
          status: 201,
          json: {
            id: CREATED_ZONE_ID,
            name: body.name,
            tariff: { id: 2, name: 'Минск, стандарт' },
            priority: body.priority,
            isActive: body.isActive,
            vertexCount: 4,
            areaKm2: 3.2,
            updatedAt: '2026-11-04T09:00:00.000Z',
            polygon: body.polygon,
          },
        })
      : route.fulfill(stub.failure);
  });

  return stub;
}

export function drawMap(page: Page): Locator {
  return page.getByRole('region', { name: 'Карта: граница зоны' });
}

async function scrollMapElement(map: Locator, block: ScrollLogicalPosition): Promise<void> {
  await map.evaluate((element, position) => {
    element.scrollIntoView({ block: position, behavior: 'instant' });
  }, block);
  await map.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

export async function ensureDrawMapInView(page: Page, y = 0.5): Promise<void> {
  const map = drawMap(page);
  const box = await map.boundingBox();
  const viewportHeight = page.viewportSize()?.height ?? 0;

  if (box === null || viewportHeight <= 0) {
    return;
  }

  const targetY = box.y + box.height * y;
  const mapOverflows = box.y < 0 || box.y + box.height > viewportHeight;
  const targetOffscreen = targetY < 0 || targetY >= viewportHeight;

  if (box.height <= viewportHeight && mapOverflows) {
    await scrollMapElement(map, 'end');
  } else if (targetOffscreen) {
    await scrollMapElement(map, 'center');
  }
}

export async function clickClientPoint(page: Page, x: number, y: number): Promise<void> {
  await page.mouse.move(x, y, { steps: 4 });
  await page.mouse.click(x, y);
}

export async function clickAt(page: Page, x: number, y: number): Promise<void> {
  await ensureDrawMapInView(page, y);
  const box = await drawMap(page).boundingBox();
  const left = box?.x ?? 0;
  const top = box?.y ?? 0;
  const width = box?.width ?? 0;
  const height = box?.height ?? 0;
  await clickClientPoint(page, left + width * x, top + height * y);
}

export async function activateDrawTool(page: Page, label: string): Promise<void> {
  const button = page.getByRole('button', { name: label });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

export async function drawClosedPolygon(
  page: Page,
  points: readonly [number, number][],
  clickPoint: (x: number, y: number) => Promise<void> = (x, y) => clickAt(page, x, y),
): Promise<void> {
  await activateDrawTool(page, 'Многоугольник');

  for (let index = 0; index < points.length; index += 1) {
    const [x, y] = points[index];
    await clickPoint(x, y);
    await expect(drawMap(page).locator(VERTEX_MARKER_SELECTOR)).toHaveCount(index + 2);
  }

  const [startX, startY] = points[0];
  await clickPoint(startX, startY);
  await expect(drawMap(page).locator(DRAFT_PATH_SELECTOR)).toHaveCount(1);
}

export async function drawSquare(page: Page): Promise<void> {
  await drawClosedPolygon(page, [
    [0.2, 0.75],
    [0.3, 0.75],
    [0.3, 0.88],
    [0.2, 0.88],
  ]);
}

export async function vertexOnScreen(
  path: Locator,
  index: number,
): Promise<{ x: number; y: number }> {
  return path.evaluate((element, at) => {
    const svgPath = element as SVGPathElement;
    const numbers = (svgPath.getAttribute('d') ?? '').match(/-?\d+(\.\d+)?/g) ?? [];
    const matrix = svgPath.getScreenCTM();
    const x = Number(numbers[at * 2]);
    const y = Number(numbers[at * 2 + 1]);

    return {
      x: (matrix?.a ?? 1) * x + (matrix?.c ?? 0) * y + (matrix?.e ?? 0),
      y: (matrix?.b ?? 0) * x + (matrix?.d ?? 1) * y + (matrix?.f ?? 0),
    };
  }, index);
}

export function ringOf(body: Record<string, unknown> | undefined): number[][] {
  const polygon = body?.polygon;

  return Array.isArray(polygon) && Array.isArray(polygon[0]) ? (polygon[0] as number[][]) : [];
}

export async function drawSquareInside(page: Page, path: Locator): Promise<void> {
  await ensureDrawMapInView(page);
  const box = await path.boundingBox();
  const left = box?.x ?? 0;
  const top = box?.y ?? 0;
  const width = box?.width ?? 0;
  const height = box?.height ?? 0;
  await drawClosedPolygon(
    page,
    [
      [0.2, 0.62],
      [0.35, 0.62],
      [0.35, 0.78],
      [0.2, 0.78],
    ],
    (x, y) => clickClientPoint(page, left + width * x, top + height * y),
  );
}
