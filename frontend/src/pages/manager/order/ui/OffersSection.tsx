import { useMemo, useState } from 'react';
import type { ManagerOrderOffer } from '@/shared/staff-api';
import { Section } from '@/shared/ui/section';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { OFFER_ANSWER_CLASSES, OFFER_ANSWER_LABELS } from '../config/offers';
import { MANAGER_ORDER_TEXTS, OFFERS_TEXTS } from '../config/texts';
import {
  DEFAULT_OFFER_SORT,
  OFFER_SORT_OPTIONS,
  type OfferSort,
  sortOffers,
} from '../lib/offers-sort';
import { offerPickupText } from '../lib/order-facts';
import { OffersTable } from './OffersTable';

function offerKey(offer: ManagerOrderOffer): string {
  return `${offer.round}:${offer.courier.id}:${offer.offeredAt.getTime()}`;
}

function OffersList({ offers }: { offers: readonly ManagerOrderOffer[] }) {
  return (
    <ul className="flex flex-col lg:hidden">
      {offers.map((offer) => (
        <li
          key={offerKey(offer)}
          className="flex min-h-14 items-center justify-between gap-3 border-b border-border"
        >
          <TruncatedText text={offer.courier.name} className="min-w-0" />
          <span className="flex shrink-0 flex-col items-end">
            <span className="font-semibold tabular-nums">{offerPickupText(offer)}</span>
            <span className={`text-small ${OFFER_ANSWER_CLASSES[offer.status]}`}>
              {OFFER_ANSWER_LABELS[offer.status]}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function OffersSection({ offers }: { offers: readonly ManagerOrderOffer[] }) {
  const [sort, setSort] = useState<OfferSort>(DEFAULT_OFFER_SORT);
  const sortedOffers = useMemo(() => sortOffers(offers, sort), [offers, sort]);

  return (
    <Section title={MANAGER_ORDER_TEXTS.SECTION_OFFERS}>
      {offers.length > 1 ? (
        <div className="mb-2 lg:hidden">
          <Select<OfferSort>
            label={OFFERS_TEXTS.SORT}
            labelMode={SELECT_LABEL.HIDDEN}
            options={OFFER_SORT_OPTIONS}
            value={sort}
            onChange={setSort}
          />
        </div>
      ) : null}
      <OffersTable offers={sortedOffers} sort={sort} onSort={setSort} />
      <OffersList offers={sortedOffers} />
    </Section>
  );
}
