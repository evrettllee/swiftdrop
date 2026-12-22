import { CheckIcon, WineIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import {
  COLOR_TRANSITION_CLASS,
  ICON_SIZE,
  ICON_WEIGHT,
  PACKAGE_VALUE_MAX_LENGTH,
} from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { Input } from '@/shared/ui/input';
import { PACKAGE_DIMENSIONS, PACKAGE_FIELD } from '../config/package';
import { PACKAGE_TEXTS } from '../config/texts';
import type { PackageForm } from '../model/usePackageForm';

type PackageFieldsLayout = 'stacked' | 'row';

const GRID_CLASSES: Record<PackageFieldsLayout, string> = {
  stacked: 'grid grid-cols-3 gap-3',
  row: 'grid grid-cols-3 gap-4 lg:grid-cols-4 lg:gap-6',
};

const WEIGHT_CLASSES: Record<PackageFieldsLayout, string> = {
  stacked: 'col-span-3 mb-1',
  row: 'col-span-3 lg:col-span-1',
};

const FRAGILE_TILE_CLASS = joinClassNames(
  'flex w-full cursor-pointer items-center gap-3 rounded-md border border-border bg-surface p-3 text-start',
  'hover:bg-surface-muted',
  'has-[:checked]:border-accent has-[:checked]:bg-selected',
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
  'has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60',
  COLOR_TRANSITION_CLASS,
);

const FRAGILE_CHECKBOX_CLASS = joinClassNames(
  'flex size-5 shrink-0 items-center justify-center rounded-sm border border-fg-muted bg-surface text-on-primary',
  '[&>svg]:hidden peer-checked:[&>svg]:block peer-checked:border-primary peer-checked:bg-primary',
  'peer-disabled:border-border peer-disabled:bg-field',
  COLOR_TRANSITION_CLASS,
);

type PackageFieldsProps = {
  form: PackageForm;
  layout?: PackageFieldsLayout;
};

function Unit({ children }: { children: string }) {
  return <span className="pe-3 text-small text-fg-secondary">{children}</span>;
}

export function PackageFields({ form, layout = 'stacked' }: PackageFieldsProps) {
  const { field, checkbox } = form;
  const fragileId = useId();
  const fragileDescriptionId = `${fragileId}-description`;

  return (
    <div className="flex flex-col gap-4">
      <div className={GRID_CLASSES[layout]}>
        <div className={WEIGHT_CLASSES[layout]}>
          <Input
            label={PACKAGE_TEXTS.WEIGHT}
            inputMode="decimal"
            maxLength={PACKAGE_VALUE_MAX_LENGTH}
            autoComplete="off"
            endAdornment={<Unit>{PACKAGE_TEXTS.UNIT_KG}</Unit>}
            {...field(PACKAGE_FIELD.WEIGHT)}
          />
        </div>
        {PACKAGE_DIMENSIONS.map(({ name, label }) => (
          <Input
            key={name}
            label={label}
            inputMode="numeric"
            maxLength={PACKAGE_VALUE_MAX_LENGTH}
            autoComplete="off"
            endAdornment={<Unit>{PACKAGE_TEXTS.UNIT_CM}</Unit>}
            {...field(name)}
          />
        ))}
      </div>
      <label htmlFor={fragileId} className={FRAGILE_TILE_CLASS}>
        <input
          id={fragileId}
          type="checkbox"
          aria-describedby={fragileDescriptionId}
          className="peer sr-only"
          {...checkbox(PACKAGE_FIELD.FRAGILE)}
        />
        <WineIcon
          size={ICON_SIZE.MEDIUM}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="shrink-0 text-fg-secondary peer-checked:text-accent"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-body font-semibold text-fg">{PACKAGE_TEXTS.FRAGILE}</span>
          <span id={fragileDescriptionId} className="text-small text-fg-secondary">
            {PACKAGE_TEXTS.FRAGILE_DESCRIPTION}
          </span>
        </span>
        <span aria-hidden="true" className={FRAGILE_CHECKBOX_CLASS}>
          <CheckIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} />
        </span>
      </label>
    </div>
  );
}
