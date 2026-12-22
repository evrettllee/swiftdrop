import { expect, type Locator, type Page } from '@playwright/test';

export type OrderCardReviewGeometry = {
  cardWidth: number;
  buttonWidth: number;
  widthDiff: number;
  rightGap: number;
  hasOverflow: boolean;
};

const MAX_HEIGHT_DIFF_PX = 1;
const MAX_DESKTOP_RIGHT_GAP_PX = 24;
const MAX_MOBILE_WIDTH_DIFF_PX = 40;
const OVERFLOW_TOLERANCE_PX = 1;

export async function measureOrderCardReviewGeometry(
  page: Page,
  orderText: string,
  buttonName: string,
): Promise<OrderCardReviewGeometry | null> {
  return page.evaluate(
    ({ orderText: targetOrder, buttonName: targetButton, overflowTolerance }) => {
      const card = Array.from(document.querySelectorAll('article')).find((el) =>
        el.textContent?.includes(targetOrder),
      );
      if (!card) return null;

      const button = Array.from(card.querySelectorAll('button')).find(
        (el) => el.textContent?.trim() === targetButton,
      );
      if (!button) return null;

      const cardRect = card.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      if (
        cardRect.width <= 0 ||
        cardRect.height <= 0 ||
        buttonRect.width <= 0 ||
        buttonRect.height <= 0
      ) {
        return null;
      }

      return {
        cardWidth: cardRect.width,
        buttonWidth: buttonRect.width,
        widthDiff: cardRect.width - buttonRect.width,
        rightGap: cardRect.right - buttonRect.right,
        hasOverflow: document.documentElement.scrollWidth > window.innerWidth + overflowTolerance,
      };
    },
    { orderText, buttonName, overflowTolerance: OVERFLOW_TOLERANCE_PX },
  );
}

export async function expectMatchingControlMetrics(first: Locator, second: Locator): Promise<void> {
  await expect
    .poll(async () => {
      const [firstBox, secondBox] = await Promise.all([first.boundingBox(), second.boundingBox()]);
      if (
        firstBox === null ||
        secondBox === null ||
        firstBox.height <= 0 ||
        secondBox.height <= 0
      ) {
        return null;
      }
      return Math.abs(firstBox.height - secondBox.height) <= MAX_HEIGHT_DIFF_PX;
    })
    .toBe(true);

  const [firstFont, secondFont] = await Promise.all([
    first.evaluate((el) => getComputedStyle(el).fontSize),
    second.evaluate((el) => getComputedStyle(el).fontSize),
  ]);
  expect(firstFont).toBe(secondFont);
}

export async function expectDesktopReviewAlignment(
  page: Page,
  orderText: string,
  buttonName: string,
): Promise<void> {
  await expect
    .poll(async () => {
      const geometry = await measureOrderCardReviewGeometry(page, orderText, buttonName);
      if (geometry === null) return null;
      return geometry.rightGap >= 0 && geometry.rightGap < MAX_DESKTOP_RIGHT_GAP_PX;
    })
    .toBe(true);
}

export async function expectMobileReviewFullWidth(
  page: Page,
  orderText: string,
  buttonName: string,
): Promise<void> {
  await expect
    .poll(async () => {
      const geometry = await measureOrderCardReviewGeometry(page, orderText, buttonName);
      if (geometry === null) return null;
      return (
        !geometry.hasOverflow &&
        geometry.widthDiff >= 0 &&
        geometry.widthDiff < MAX_MOBILE_WIDTH_DIFF_PX
      );
    })
    .toBe(true);
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        (tolerance) => document.documentElement.scrollWidth <= window.innerWidth + tolerance,
        OVERFLOW_TOLERANCE_PX,
      ),
    )
    .toBe(true);
}
