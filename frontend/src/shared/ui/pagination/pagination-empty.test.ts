import { expect, test } from '@playwright/test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CursorFeedFooter } from './CursorFeedFooter';
import { PageSizeSelect } from './PageSizeSelect';
import { Pagination } from './Pagination';

const noop = () => undefined;

test('should render only page-size selector when pagination total is zero', () => {
  const html = renderToStaticMarkup(
    createElement(Pagination, {
      page: 1,
      totalPages: 1,
      total: 0,
      pageSize: 20,
      onChange: noop,
      start: createElement(PageSizeSelect, { value: 20, onChange: noop }),
    }),
  );

  expect(html).toContain('Показывать по');
  expect(html).not.toContain('из 0');
  expect(html).not.toContain('Страница');
});

test('should render nothing for empty pagination without start selector', () => {
  const html = renderToStaticMarkup(
    createElement(Pagination, {
      page: 1,
      totalPages: 1,
      total: 0,
      pageSize: 20,
      onChange: noop,
    }),
  );

  expect(html).toBe('');
});

test('should render full range and page counter when pagination has records', () => {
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

test('should hide shown counter when cursor feed is empty and keep batch-size selector', () => {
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

  expect(html).toContain('Показывать по');
  expect(html).not.toContain('Показано');
  expect(html).not.toContain('Показать ещё');
});
