import { APP_LOCALE } from '@/shared/config';
import {
  ORDER_OFFER_STATUS,
  type ManagerOrderOffer,
  type OrderOfferStatus,
} from '@/shared/staff-api';
import { HEADER_SORT_DIRECTION, type HeaderSortValue } from '@/shared/ui/table';
import { OFFERS_TEXTS } from '../config/texts';

export const OFFER_SORT_KEY = {
  COURIER: 'courier',
  PICKUP: 'pickup',
  STATUS: 'status',
  TIME: 'time',
} as const;

export type OfferSortKey = (typeof OFFER_SORT_KEY)[keyof typeof OFFER_SORT_KEY];
export type OfferSort = HeaderSortValue<OfferSortKey>;

export const DEFAULT_OFFER_SORT: OfferSort = `${OFFER_SORT_KEY.TIME}:${HEADER_SORT_DIRECTION.DESC}`;

export const OFFER_SORT_OPTIONS: readonly { value: OfferSort; label: string }[] = [
  {
    value: `${OFFER_SORT_KEY.TIME}:${HEADER_SORT_DIRECTION.DESC}`,
    label: OFFERS_TEXTS.SORT_TIME_DESC,
  },
  {
    value: `${OFFER_SORT_KEY.TIME}:${HEADER_SORT_DIRECTION.ASC}`,
    label: OFFERS_TEXTS.SORT_TIME_ASC,
  },
  {
    value: `${OFFER_SORT_KEY.PICKUP}:${HEADER_SORT_DIRECTION.ASC}`,
    label: OFFERS_TEXTS.SORT_PICKUP_ASC,
  },
  {
    value: `${OFFER_SORT_KEY.PICKUP}:${HEADER_SORT_DIRECTION.DESC}`,
    label: OFFERS_TEXTS.SORT_PICKUP_DESC,
  },
  {
    value: `${OFFER_SORT_KEY.COURIER}:${HEADER_SORT_DIRECTION.ASC}`,
    label: OFFERS_TEXTS.SORT_COURIER_ASC,
  },
  {
    value: `${OFFER_SORT_KEY.COURIER}:${HEADER_SORT_DIRECTION.DESC}`,
    label: OFFERS_TEXTS.SORT_COURIER_DESC,
  },
  {
    value: `${OFFER_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.ASC}`,
    label: OFFERS_TEXTS.SORT_STATUS_ASC,
  },
  {
    value: `${OFFER_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.DESC}`,
    label: OFFERS_TEXTS.SORT_STATUS_DESC,
  },
];

const ANSWER_RANK: Record<OrderOfferStatus, number> = {
  [ORDER_OFFER_STATUS.PENDING]: 0,
  [ORDER_OFFER_STATUS.ACCEPTED]: 1,
  [ORDER_OFFER_STATUS.DECLINED]: 2,
  [ORDER_OFFER_STATUS.EXPIRED]: 3,
  [ORDER_OFFER_STATUS.REVOKED]: 4,
};

const collator = new Intl.Collator(APP_LOCALE);

function parseOfferSort(sort: OfferSort) {
  const [rawKey, rawDirection] = sort.split(':');
  const key =
    Object.values(OFFER_SORT_KEY).find((candidate) => candidate === rawKey) ?? OFFER_SORT_KEY.TIME;
  const direction =
    rawDirection === HEADER_SORT_DIRECTION.ASC
      ? HEADER_SORT_DIRECTION.ASC
      : HEADER_SORT_DIRECTION.DESC;

  return { key, direction };
}

function compareOfferField(
  left: ManagerOrderOffer,
  right: ManagerOrderOffer,
  key: OfferSortKey,
): number {
  switch (key) {
    case OFFER_SORT_KEY.COURIER:
      return collator.compare(left.courier.name, right.courier.name);
    case OFFER_SORT_KEY.PICKUP:
      return left.pickupEtaSec - right.pickupEtaSec;
    case OFFER_SORT_KEY.STATUS:
      return ANSWER_RANK[left.status] - ANSWER_RANK[right.status];
    case OFFER_SORT_KEY.TIME:
      return left.offeredAt.getTime() - right.offeredAt.getTime();
  }
}

export function sortOffers(
  offers: readonly ManagerOrderOffer[],
  sort: OfferSort,
): ManagerOrderOffer[] {
  const parsed = parseOfferSort(sort);
  const sign = parsed.direction === HEADER_SORT_DIRECTION.ASC ? 1 : -1;

  return [...offers].sort(
    (left, right) =>
      compareOfferField(left, right, parsed.key) * sign ||
      right.offeredAt.getTime() - left.offeredAt.getTime() ||
      left.round - right.round ||
      left.courier.id - right.courier.id,
  );
}
