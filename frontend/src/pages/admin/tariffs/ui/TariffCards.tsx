import { PencilSimpleIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT, type ListPageSize } from '@/shared/config';
import { formatShortDay, formatShortPersonName } from '@/shared/lib/format';
import { IconButton } from '@/shared/ui/icon-button';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import { Switch } from '@/shared/ui/switch';
import type { AdminTariff } from '../api/admin-tariffs';
import { ADMIN_TARIFFS_TEXTS as TEXTS } from '../config/texts';
import { formatPrice } from '../lib/number-input';
import { TARIFF_SORTS, type TariffSort } from '../lib/tariffs-sort';
import { zonesText } from '../lib/zones';
import type { TariffEdit } from '../model/useTariffEdit';
import type { useTariffStatus } from '../model/useTariffStatus';

const SORT_OPTION_LABELS: Record<TariffSort, string> = {
  'status:desc': TEXTS.SORT_STATUS_DESC,
  'status:asc': TEXTS.SORT_STATUS_ASC,
  'name:asc': TEXTS.SORT_NAME_ASC,
  'name:desc': TEXTS.SORT_NAME_DESC,
  'minPrice:asc': TEXTS.SORT_MIN_ASC,
  'minPrice:desc': TEXTS.SORT_MIN_DESC,
  'pricePerKm:asc': TEXTS.SORT_KM_ASC,
  'pricePerKm:desc': TEXTS.SORT_KM_DESC,
  'pricePerKg:asc': TEXTS.SORT_KG_ASC,
  'pricePerKg:desc': TEXTS.SORT_KG_DESC,
  'fragileFee:asc': TEXTS.SORT_FRAGILE_ASC,
  'fragileFee:desc': TEXTS.SORT_FRAGILE_DESC,
  'zones:desc': TEXTS.SORT_ZONES_DESC,
  'zones:asc': TEXTS.SORT_ZONES_ASC,
  'updatedAt:desc': TEXTS.SORT_UPDATED_DESC,
  'updatedAt:asc': TEXTS.SORT_UPDATED_ASC,
};

const SORT_OPTIONS = TARIFF_SORTS.map((value) => ({
  value,
  label: SORT_OPTION_LABELS[value],
}));

function Price({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col">
      <span className="text-small text-fg-secondary">{label}</span>
      <span className="font-semibold tabular-nums">{`${formatPrice(value)} ${TEXTS.CURRENCY}`}</span>
    </div>
  );
}

type TariffCardProps = {
  tariff: AdminTariff;
  edit: TariffEdit;
  status: ReturnType<typeof useTariffStatus>;
};

function TariffCard({ tariff, edit, status }: TariffCardProps) {
  const person =
    tariff.updatedBy === null
      ? null
      : formatShortPersonName(tariff.updatedBy.firstName, tariff.updatedBy.lastName);

  return (
    <article className="flex flex-col gap-3 rounded-lg bg-surface p-4 shadow-md dark:border dark:border-border">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-body font-semibold break-words">{tariff.name}</h2>
        <IconButton
          aria-label={TEXTS.edit(tariff.name)}
          onClick={() => edit.startEdit(tariff)}
          className="-me-2 text-fg-secondary"
        >
          <PencilSimpleIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
        </IconButton>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Price label={TEXTS.LABEL_KM} value={tariff.pricePerKm} />
        <Price label={TEXTS.LABEL_KG} value={tariff.pricePerKg} />
        <Price label={TEXTS.LABEL_MIN} value={tariff.minPrice} />
        <Price label={TEXTS.LABEL_FRAGILE} value={tariff.fragileFee} />
      </div>
      <div className="flex flex-col gap-1 text-small">
        <span>{zonesText(tariff.zones, true)}</span>
        <span className="text-fg-secondary tabular-nums">
          {TEXTS.changed(formatShortDay(tariff.updatedAt), person)}
        </span>
      </div>
      <Switch
        isOn={tariff.isActive}
        disabled={status.busyId === tariff.tariffId}
        label={TEXTS.switchLabel(tariff.name)}
        className="self-start"
        onChange={(isOn) => status.toggle(tariff, isOn)}
      >
        {tariff.isActive ? TEXTS.ON : TEXTS.OFF}
      </Switch>
    </article>
  );
}

type TariffCardsProps = {
  items: readonly AdminTariff[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: ListPageSize;
  sort: TariffSort;
  edit: TariffEdit;
  status: ReturnType<typeof useTariffStatus>;
  onPage: (page: number) => void;
  onPageSize: (size: ListPageSize) => void;
  onSort: (sort: TariffSort) => void;
};

export function TariffCards({
  items,
  total,
  page,
  totalPages,
  pageSize,
  sort,
  edit,
  status,
  onPage,
  onPageSize,
  onSort,
}: TariffCardsProps) {
  return (
    <div className="flex flex-col gap-4">
      <Select<TariffSort>
        label={TEXTS.SORT}
        labelMode={SELECT_LABEL.HIDDEN}
        options={SORT_OPTIONS}
        value={sort}
        onChange={onSort}
      />
      <ul aria-label={TEXTS.TABLE_LABEL} className="flex flex-col gap-4">
        {items.map((tariff) => (
          <li key={tariff.tariffId}>
            <TariffCard tariff={tariff} edit={edit} status={status} />
          </li>
        ))}
      </ul>
      {total > 0 ? (
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={pageSize}
          onChange={onPage}
          start={<PageSizeSelect value={pageSize} onChange={onPageSize} />}
        />
      ) : null}
    </div>
  );
}
