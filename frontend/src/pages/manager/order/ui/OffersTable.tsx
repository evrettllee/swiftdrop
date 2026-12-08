import { formatTime } from '@/shared/lib/format';
import type { ManagerOrderOffer } from '@/shared/staff-api';
import {
  HEADER_SORT_DIRECTION,
  type HeaderSortDirection,
  headerSortState,
  nextHeaderSort,
  TABLE_ALIGN,
  TableCell,
  TableHeaderCell,
} from '@/shared/ui/table';
import { OFFER_ANSWER_CLASSES, OFFER_ANSWER_LABELS } from '../config/offers';
import { OFFERS_TEXTS } from '../config/texts';
import { OFFER_SORT_KEY, type OfferSort, type OfferSortKey } from '../lib/offers-sort';
import { offerPickupText, offerVehicleLabel } from '../lib/order-facts';

const EDGE_CELL_CLASS = 'first:ps-0 last:pe-0';

function offerKey(offer: ManagerOrderOffer): string {
  return `${offer.round}:${offer.courier.id}:${offer.offeredAt.getTime()}`;
}

type OffersTableProps = {
  offers: readonly ManagerOrderOffer[];
  sort: OfferSort;
  onSort: (sort: OfferSort) => void;
};

export function OffersTable({ offers, sort, onSort }: OffersTableProps) {
  const sortProps = (
    key: OfferSortKey,
    firstDirection: HeaderSortDirection = HEADER_SORT_DIRECTION.ASC,
  ) => ({
    sort: headerSortState(sort, key),
    onSort: () => onSort(nextHeaderSort(sort, key, firstDirection)),
  });

  return (
    <table className="hidden w-full border-collapse text-small lg:table">
      <thead>
        <tr>
          <TableHeaderCell className={EDGE_CELL_CLASS} {...sortProps(OFFER_SORT_KEY.COURIER)}>
            {OFFERS_TEXTS.COURIER}
          </TableHeaderCell>
          <TableHeaderCell
            align={TABLE_ALIGN.END}
            className={`pe-4 ${EDGE_CELL_CLASS}`}
            {...sortProps(OFFER_SORT_KEY.PICKUP)}
          >
            {OFFERS_TEXTS.PICKUP}
          </TableHeaderCell>
          <TableHeaderCell className={EDGE_CELL_CLASS} {...sortProps(OFFER_SORT_KEY.STATUS)}>
            {OFFERS_TEXTS.ANSWER}
          </TableHeaderCell>
          <TableHeaderCell
            align={TABLE_ALIGN.END}
            className={EDGE_CELL_CLASS}
            {...sortProps(OFFER_SORT_KEY.TIME, HEADER_SORT_DIRECTION.DESC)}
          >
            {OFFERS_TEXTS.TIME}
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {offers.map((offer) => {
          const vehicle = offerVehicleLabel(offer);

          return (
            <tr key={offerKey(offer)} className="[&:last-child>td]:border-b-0">
              <TableCell className={EDGE_CELL_CLASS}>
                <span className="flex flex-col">
                  <span className="text-body">{offer.courier.name}</span>
                  {vehicle === null ? null : (
                    <span className="text-caption text-fg-secondary">{vehicle}</span>
                  )}
                </span>
              </TableCell>
              <TableCell
                align={TABLE_ALIGN.END}
                className={`pe-4 font-semibold tabular-nums ${EDGE_CELL_CLASS}`}
              >
                {offerPickupText(offer)}
              </TableCell>
              <TableCell className={`${OFFER_ANSWER_CLASSES[offer.status]} ${EDGE_CELL_CLASS}`}>
                {OFFER_ANSWER_LABELS[offer.status]}
              </TableCell>
              <TableCell
                align={TABLE_ALIGN.END}
                className={`text-fg-secondary tabular-nums ${EDGE_CELL_CLASS}`}
              >
                {formatTime(offer.offeredAt)}
              </TableCell>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
