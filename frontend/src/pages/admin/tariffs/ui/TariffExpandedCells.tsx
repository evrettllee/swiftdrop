import { Button } from '@/shared/ui/button';
import { Switch } from '@/shared/ui/switch';
import { TableCell } from '@/shared/ui/table';
import type { AdminTariff } from '../api/admin-tariffs';
import { NAME_MAX_LENGTH, PRICE_FIELDS, TARIFF_FIELD, type PriceField } from '../config/limits';
import { ADMIN_TARIFFS_TEXTS as TEXTS, EDIT_TEXTS } from '../config/texts';
import { zonesText } from '../lib/zones';
import { NEW_TARIFF, type TariffEdit } from '../model/useTariffEdit';
import { CellField } from './CellField';
import { ChangedText } from './ChangedText';

const TARIFF_COLUMN_COUNT = 9;

const PRICE_FIELD_META: Record<PriceField, { header: string; label: string }> = {
  pricePerKm: { header: TEXTS.COLUMN_KM, label: EDIT_TEXTS.KM_LABEL },
  pricePerKg: { header: TEXTS.COLUMN_KG, label: EDIT_TEXTS.KG_LABEL },
  minPrice: { header: TEXTS.COLUMN_MIN, label: EDIT_TEXTS.MIN_LABEL },
  fragileFee: { header: TEXTS.COLUMN_FRAGILE, label: EDIT_TEXTS.FRAGILE_LABEL },
};

type TariffExpandedCellsProps = {
  tariff: AdminTariff | null;
  edit: TariffEdit;
  viewportWidth: number;
};

export function TariffExpandedCells({ tariff, edit, viewportWidth }: TariffExpandedCellsProps) {
  const { draft, errors } = edit;

  if (draft === null) {
    return null;
  }

  const isOn = tariff?.isActive ?? true;

  return (
    <TableCell colSpan={TARIFF_COLUMN_COUNT} className="p-0">
      <div
        className="sticky start-0 flex flex-col gap-4 p-4"
        style={viewportWidth > 0 ? { width: `${viewportWidth}px` } : undefined}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-60 flex-1 flex-col gap-1 sm:max-w-sm">
            <span aria-hidden="true" className="text-caption font-medium text-fg-secondary">
              {TEXTS.COLUMN_NAME}
            </span>
            <CellField
              autoFocus
              fullWidth
              label={EDIT_TEXTS.NAME_LABEL}
              placeholder={EDIT_TEXTS.NAME_PLACEHOLDER}
              maxLength={NAME_MAX_LENGTH}
              value={draft.name}
              error={errors[TARIFF_FIELD.NAME]}
              onChange={(value) => edit.change(TARIFF_FIELD.NAME, value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-small text-fg-secondary">
            <span>{`${TEXTS.COLUMN_ZONES}: ${zonesText(tariff?.zones ?? [], false)}`}</span>
            <span className="inline-flex items-center gap-1.5">
              <span>{`${TEXTS.COLUMN_CHANGED}:`}</span>
              <ChangedText tariff={tariff} />
            </span>
            <Switch
              isOn={isOn}
              disabled
              className="disabled:opacity-100!"
              label={tariff === null ? TEXTS.NEW : TEXTS.switchLabel(tariff.name)}
              onChange={() => undefined}
            >
              {isOn ? TEXTS.ON : TEXTS.OFF}
            </Switch>
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-3 xl:grid-cols-4">
            {PRICE_FIELDS.map((field) => (
              <div key={field} className="flex min-w-0 flex-col gap-1">
                <span aria-hidden="true" className="text-caption font-medium text-fg-secondary">
                  {PRICE_FIELD_META[field].header}
                </span>
                <CellField
                  isNumber
                  fullWidth
                  label={PRICE_FIELD_META[field].label}
                  placeholder={EDIT_TEXTS.PRICE_PLACEHOLDER}
                  value={draft[field]}
                  error={errors[field]}
                  onChange={(value) => edit.change(field, value)}
                />
              </div>
            ))}
          </div>
          <div className="ms-auto flex shrink-0 items-center gap-2 pt-1">
            <Button variant="text" disabled={edit.isSubmitting} onClick={edit.cancel}>
              {EDIT_TEXTS.CANCEL}
            </Button>
            <Button loading={edit.isSubmitting} onClick={() => void edit.submit()}>
              {edit.target === NEW_TARIFF ? EDIT_TEXTS.CREATE : EDIT_TEXTS.SAVE}
            </Button>
          </div>
        </div>
      </div>
    </TableCell>
  );
}
