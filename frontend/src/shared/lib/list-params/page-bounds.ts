import { useEffect } from 'react';

export function totalPagesOf(total: number, pageSize: number): number {
  return total <= 0 ? 1 : Math.max(1, Math.ceil(total / pageSize));
}

export function normalizePageNumber(page: number, total: number, pageSize: number): number {
  const maxPage = totalPagesOf(total, pageSize);

  return Math.min(Math.max(1, Math.trunc(page) || 1), maxPage);
}

export function usePageBoundsClamp(
  isReady: boolean,
  page: number,
  total: number,
  pageSize: number,
  onClamp: (validPage: number) => void,
): void {
  const maxPage = totalPagesOf(total, pageSize);

  useEffect(() => {
    if (isReady && page > maxPage) {
      onClamp(maxPage);
    }
  }, [isReady, page, maxPage, onClamp]);
}
