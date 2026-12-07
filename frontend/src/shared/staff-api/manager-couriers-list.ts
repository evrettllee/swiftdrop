import { z } from 'zod';
import { http } from '@/shared/api';
import type { ListPageSize } from '@/shared/config';
import {
  courierMapItemSchema,
  type CouriersMapQuery,
  toCouriersSearchParams,
} from './manager-couriers-map';
import { MANAGER_ORDERS_PARAM } from './manager-orders-params';

export const MANAGER_COURIERS_API_PATH = '/manager/couriers';

export const MANAGER_COURIER_SORT_KEY = {
  STATUS: 'status',
  NAME: 'name',
  PHONE: 'phone',
  VEHICLE: 'vehicle',
  RATING: 'rating',
  ACTIVE_ORDER: 'activeOrder',
  ACTIVITY: 'activity',
} as const;

export const MANAGER_COURIER_SORT = {
  STATUS_ASC: 'status:asc',
  STATUS_DESC: 'status:desc',
  NAME_ASC: 'name:asc',
  NAME_DESC: 'name:desc',
  PHONE_ASC: 'phone:asc',
  PHONE_DESC: 'phone:desc',
  VEHICLE_ASC: 'vehicle:asc',
  VEHICLE_DESC: 'vehicle:desc',
  RATING_DESC: 'rating:desc',
  RATING_ASC: 'rating:asc',
  ACTIVE_ORDER_ASC: 'activeOrder:asc',
  ACTIVE_ORDER_DESC: 'activeOrder:desc',
  ACTIVITY_DESC: 'activity:desc',
  ACTIVITY_ASC: 'activity:asc',
} as const;

export const MANAGER_COURIER_SORT_VALUES = [
  MANAGER_COURIER_SORT.STATUS_ASC,
  MANAGER_COURIER_SORT.STATUS_DESC,
  MANAGER_COURIER_SORT.NAME_ASC,
  MANAGER_COURIER_SORT.NAME_DESC,
  MANAGER_COURIER_SORT.PHONE_ASC,
  MANAGER_COURIER_SORT.PHONE_DESC,
  MANAGER_COURIER_SORT.VEHICLE_ASC,
  MANAGER_COURIER_SORT.VEHICLE_DESC,
  MANAGER_COURIER_SORT.RATING_DESC,
  MANAGER_COURIER_SORT.RATING_ASC,
  MANAGER_COURIER_SORT.ACTIVE_ORDER_ASC,
  MANAGER_COURIER_SORT.ACTIVE_ORDER_DESC,
  MANAGER_COURIER_SORT.ACTIVITY_DESC,
  MANAGER_COURIER_SORT.ACTIVITY_ASC,
] as const;

export type ManagerCourierSort = (typeof MANAGER_COURIER_SORT_VALUES)[number];

export const DEFAULT_MANAGER_COURIERS_SORT: ManagerCourierSort = MANAGER_COURIER_SORT.STATUS_ASC;

export const managerCourierSortSchema = z.enum(MANAGER_COURIER_SORT_VALUES);

export const managerCouriersPageSchema = z.object({
  items: z.array(courierMapItemSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
  until: z.number().nullable(),
});

export type ManagerCouriersPage = z.infer<typeof managerCouriersPageSchema>;

export type ManagerCouriersQuery = CouriersMapQuery & {
  sort: ManagerCourierSort;
  page: number;
  limit: ListPageSize;
  until: number | null;
};

export async function getManagerCouriers(
  request: ManagerCouriersQuery,
  signal?: AbortSignal,
): Promise<ManagerCouriersPage> {
  const query = toCouriersSearchParams(request);
  query.set(MANAGER_ORDERS_PARAM.SORT, request.sort);
  query.set(MANAGER_ORDERS_PARAM.PAGE, String(request.page));
  query.set(MANAGER_ORDERS_PARAM.LIMIT, String(request.limit));

  if (request.until !== null) {
    query.set(MANAGER_ORDERS_PARAM.UNTIL, String(request.until));
  }

  return managerCouriersPageSchema.parse(
    await http.get(`${MANAGER_COURIERS_API_PATH}?${query.toString()}`, { signal }),
  );
}
