import { z } from 'zod';
import { DEFAULT_LIST_PAGE_SIZE, LIST_PAGE_SIZES, type ListPageSize } from '@/shared/config';

export const LIST_PAGE_SIZE = DEFAULT_LIST_PAGE_SIZE;

export const listPageSizeSchema = z.coerce
  .number()
  .refine((value): value is ListPageSize => LIST_PAGE_SIZES.some((size) => size === value));
