import { expect, test } from '@playwright/test';
import { ORDER_OFFER_STATUS, type ManagerOrderOffer } from '@/shared/staff-api';
import { VEHICLE_TYPE } from '@/shared/api';
import { HEADER_SORT_DIRECTION } from '@/shared/ui/table';
import { DEFAULT_OFFER_SORT, OFFER_SORT_KEY, sortOffers } from './offers-sort';

function makeOffer(
  patch: Partial<ManagerOrderOffer> & { round: number; id: number; name: string },
): ManagerOrderOffer {
  return {
    status: ORDER_OFFER_STATUS.DECLINED,
    offeredAt: new Date('2026-12-01T10:00:00.000Z'),
    respondedAt: null,
    pickupEtaSec: 300,
    courier: { id: patch.id, name: patch.name, vehicleType: VEHICLE_TYPE.CAR },
    ...patch,
  };
}

const OFFERS: ManagerOrderOffer[] = [
  makeOffer({
    round: 1,
    id: 10,
    name: 'Юрий Громов',
    pickupEtaSec: 600,
    status: ORDER_OFFER_STATUS.EXPIRED,
    offeredAt: new Date('2026-12-01T10:01:00.000Z'),
  }),
  makeOffer({
    round: 2,
    id: 5,
    name: 'Анна Соколова',
    pickupEtaSec: 180,
    status: ORDER_OFFER_STATUS.ACCEPTED,
    offeredAt: new Date('2026-12-01T10:05:00.000Z'),
  }),
  makeOffer({
    round: 1,
    id: 8,
    name: 'Борис Орлов',
    pickupEtaSec: 420,
    status: ORDER_OFFER_STATUS.PENDING,
    offeredAt: new Date('2026-12-01T10:03:00.000Z'),
  }),
];

test('should sort offers by time descending by default', () => {
  expect(sortOffers(OFFERS, DEFAULT_OFFER_SORT).map((o) => o.courier.id)).toEqual([5, 8, 10]);
});

test('should sort offers by courier name and pickup ETA numerically in both directions', () => {
  expect(
    sortOffers(OFFERS, `${OFFER_SORT_KEY.COURIER}:${HEADER_SORT_DIRECTION.ASC}`).map(
      (o) => o.courier.id,
    ),
  ).toEqual([5, 8, 10]);
  expect(
    sortOffers(OFFERS, `${OFFER_SORT_KEY.PICKUP}:${HEADER_SORT_DIRECTION.ASC}`).map(
      (o) => o.courier.id,
    ),
  ).toEqual([5, 8, 10]);
  expect(
    sortOffers(OFFERS, `${OFFER_SORT_KEY.PICKUP}:${HEADER_SORT_DIRECTION.DESC}`).map(
      (o) => o.courier.id,
    ),
  ).toEqual([10, 8, 5]);
});

test('should sort offers by answer rank', () => {
  expect(
    sortOffers(OFFERS, `${OFFER_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.ASC}`).map(
      (o) => o.courier.id,
    ),
  ).toEqual([8, 5, 10]);
});
