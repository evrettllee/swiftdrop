import { expect, test } from '@playwright/test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CursorFeedFooter } from './CursorFeedFooter';
import { PageSizeSelect } from './PageSizeSelect';
import { Pagination } from './Pagination';

const noop = () => undefined;

test('should hide page-size selector, range, and controls when pagination total is zero', () => {
  const withStart = renderToStaticMarkup(
    createElement(Pagination, {
      page: 1,
      totalPages: 1,
      total: 0,
      pageSize: 20,
      onChange: noop,
      start: createElement(PageSizeSelect, { value: 20, onChange: noop }),
    }),
  );
  const withoutStart = renderToStaticMarkup(
    createElement(Pagination, {
      page: 1,
      totalPages: 1,
      total: 0,
      pageSize: 20,
      onChange: noop,
    }),
  );

  expect(withStart).toBe('');
  expect(withoutStart).toBe('');
});

test('should render full range, page-size selector, and controls when pagination has records', () => {
  const html = renderToStaticMarkup(
    createElement(Pagination, {
      page: 1,
      totalPages: 1,
      total: 4,
      pageSize: 20,
      onChange: noop,
      start: createElement(PageSizeSelect, { value: 20, onChange: noop }),
    }),
  );

  expect(html).toContain('Показывать по');
  expect(html).toContain('1–4 из 4');
  expect(html).toContain('Страница 1 из 1');
});

test('should hide cursor feed footer controls and batch-size selector when empty without error', () => {
  const html = renderToStaticMarkup(
    createElement(CursorFeedFooter, {
      shown: 0,
      total: 0,
      pageSize: 50,
      hasMore: false,
      isLoading: false,
      shownText: 'Показано 0 из 0',
      onPageSizeChange: noop,
      onShowMore: noop,
    }),
  );

  expect(html).toBe('');
});
