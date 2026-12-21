import { CaretDownIcon, type Icon } from '@phosphor-icons/react';
import { useId } from 'react';
import { ICON_SIZE, ICON_WEIGHT, ID_PART } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { FieldError } from '@/shared/ui/field-error';
import { SELECT_LABEL, type SelectLabel } from './select-label';
import { type SelectOptionItem, SelectTooltipControl } from './SelectTooltipControl';

export type SelectOption<TValue extends string> = SelectOptionItem<TValue>;

const WRAPPER_CLASSES: Record<SelectLabel, string> = {
  above: 'flex flex-col gap-2',
  inline: 'flex items-center gap-2',
  hidden: 'flex',
};

const LABEL_CLASSES: Record<SelectLabel, string> = {
  above: 'text-small font-semibold text-fg',
  inline: 'text-small text-fg-secondary whitespace-nowrap',
  hidden: 'sr-only',
};

type SelectProps<TValue extends string> = {
  label: string;
  labelMode?: SelectLabel;
  options: readonly SelectOption<TValue>[];
  value: TValue;
  onChange: (value: TValue) => void;
  icon?: Icon;
  error?: string;
  className?: string;
  fieldClassName?: string;
  selectClassName?: string;
};

export function Select<TValue extends string>({
  label,
  labelMode = SELECT_LABEL.ABOVE,
  options,
  value,
  onChange,
  icon: LeadIcon,
  error,
  className = '',
  fieldClassName = '',
  selectClassName = '',
}: SelectProps<TValue>) {
  const id = useId();
  const errorId = `${id}-${ID_PART.ERROR}`;
  const hasError = error !== undefined;

  return (
    <div className={joinClassNames(WRAPPER_CLASSES[labelMode], className)}>
      <label htmlFor={id} className={LABEL_CLASSES[labelMode]}>
        {label}
      </label>
      <div className={joinClassNames('relative flex min-w-0 grow', fieldClassName)}>
        {LeadIcon === undefined ? null : (
          <LeadIcon
            size={ICON_SIZE.MEDIUM}
            weight={ICON_WEIGHT}
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-secondary"
          />
        )}
        <SelectTooltipControl
          id={id}
          options={options}
          value={value}
          hasError={hasError}
          errorId={errorId}
          hasIcon={LeadIcon !== undefined}
          selectClassName={selectClassName}
          onChange={onChange}
        />
        <CaretDownIcon
          size={ICON_SIZE.MEDIUM}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-secondary"
        />
      </div>
      {hasError ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
