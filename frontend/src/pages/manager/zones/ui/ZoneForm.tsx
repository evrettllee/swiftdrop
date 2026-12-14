import { PentagonIcon } from '@phosphor-icons/react';
import { useId, useMemo } from 'react';
import { ICON_SIZE, ICON_WEIGHT, type ListStatus } from '@/shared/config';
import { type ManagerZone, type TariffOption, ZONE_NAME_MAX_LENGTH } from '@/shared/staff-api';
import { Button } from '@/shared/ui/button';
import { FieldError } from '@/shared/ui/field-error';
import { Input } from '@/shared/ui/input';
import { Select } from '@/shared/ui/select';
import { Switch } from '@/shared/ui/switch';
import {
  type DraftErrors,
  fieldError,
  ZONE_FIELD,
  type ZoneDraft,
  type ZoneFailure,
  ZoneTariffDetails,
} from '@/entities/zone';
import { EDIT_TEXTS } from '../config/texts';

type ZoneFormProps = {
  zone: ManagerZone;
  draft: ZoneDraft;
  tariffs: readonly TariffOption[];
  tariffsStatus: ListStatus;
  errors: DraftErrors;
  failure: ZoneFailure | null;
  onChange: (patch: Partial<ZoneDraft>) => void;
  onRetryTariffs: () => void;
  onContour: () => void;
};

type ZoneActiveFieldProps = {
  isActive: boolean;
  error: string | undefined;
  onChange: (isActive: boolean) => void;
};

function ZoneActiveField({ isActive, error, onChange }: ZoneActiveFieldProps) {
  const hintId = useId();

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col">
          <span>{EDIT_TEXTS.ACTIVE}</span>
          <span id={hintId} className="text-small text-fg-secondary">
            {EDIT_TEXTS.ACTIVE_HINT}
          </span>
        </div>
        <Switch
          isOn={isActive}
          label={EDIT_TEXTS.ACTIVE}
          describedBy={hintId}
          className="shrink-0 text-fg-secondary"
          onChange={onChange}
        >
          <span className="max-lg:hidden">{isActive ? EDIT_TEXTS.ON : EDIT_TEXTS.OFF}</span>
        </Switch>
      </div>
      {error === undefined ? null : <FieldError id={`${hintId}-error`}>{error}</FieldError>}
    </div>
  );
}

export function ZoneForm({
  zone,
  draft,
  tariffs,
  tariffsStatus,
  errors,
  failure,
  onChange,
  onRetryTariffs,
  onContour,
}: ZoneFormProps) {
  const isAssignedTariffActive = tariffs.some(({ id }) => id === zone.tariff.id);
  const options = useMemo(() => {
    const list = isAssignedTariffActive ? tariffs : [zone.tariff, ...tariffs];

    return list.map(({ id, name }) => ({ value: String(id), label: name }));
  }, [isAssignedTariffActive, tariffs, zone.tariff]);

  return (
    <div className="flex flex-col gap-4 text-fg">
      <div className="flex flex-col gap-2">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_10rem] lg:gap-6">
          <Input
            label={EDIT_TEXTS.NAME}
            value={draft.name}
            maxLength={ZONE_NAME_MAX_LENGTH}
            error={errors.name ?? fieldError(failure, ZONE_FIELD.NAME)}
            onChange={(event) => onChange({ name: event.target.value })}
          />
          <Input
            label={EDIT_TEXTS.PRIORITY}
            value={draft.priority}
            inputMode="numeric"
            error={errors.priority}
            onChange={(event) => onChange({ priority: event.target.value })}
          />
        </div>
        <p className="text-small text-pretty text-fg-secondary">{EDIT_TEXTS.PRIORITY_HINT}</p>
      </div>
      <div className="flex flex-col gap-2">
        <Select
          label={EDIT_TEXTS.TARIFF}
          options={options}
          value={String(draft.tariffId)}
          error={fieldError(failure, ZONE_FIELD.TARIFF)}
          onChange={(value) => onChange({ tariffId: Number(value) })}
        />
        <ZoneTariffDetails
          tariffs={tariffs}
          status={tariffsStatus}
          selectedTariffId={draft.tariffId}
          isFallbackSelection={!isAssignedTariffActive && draft.tariffId === zone.tariff.id}
          onRetry={onRetryTariffs}
        />
      </div>
      <div className="flex flex-col *:max-lg:w-full lg:items-end">
        <Button
          variant="secondary"
          icon={<PentagonIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          onClick={onContour}
        >
          {EDIT_TEXTS.CONTOUR}
        </Button>
      </div>
      <ZoneActiveField
        isActive={draft.isActive}
        error={fieldError(failure, ZONE_FIELD.ACTIVE)}
        onChange={(isActive) => onChange({ isActive })}
      />
    </div>
  );
}
