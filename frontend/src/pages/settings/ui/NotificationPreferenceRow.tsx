import type { Icon } from '@phosphor-icons/react';
import { type ReactNode, useId } from 'react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Switch } from '@/shared/ui/switch';
import { SETTINGS_PAGE_TEXTS } from '../config/texts';

type NotificationPreferenceRowProps = {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  leadingIcon?: Icon;
  trailingIcon?: Icon;
  onChange: (nextValue: boolean) => void;
};

export function NotificationPreferenceRow({
  title,
  description,
  checked,
  disabled = false,
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  onChange,
}: NotificationPreferenceRowProps): ReactNode {
  const descriptionId = useId();
  const stateText = checked ? SETTINGS_PAGE_TEXTS.SWITCH_ON : SETTINGS_PAGE_TEXTS.SWITCH_OFF;

  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="inline-flex items-center gap-2 text-small font-semibold">
          {LeadingIcon === undefined ? null : (
            <LeadingIcon
              size={ICON_SIZE.MEDIUM}
              weight={ICON_WEIGHT}
              aria-hidden="true"
              className="shrink-0 text-fg-secondary"
            />
          )}
          <span>{title}</span>
          {TrailingIcon === undefined ? null : (
            <TrailingIcon
              size={ICON_SIZE.SMALL}
              weight={ICON_WEIGHT}
              aria-hidden="true"
              className="shrink-0 text-fg-secondary"
            />
          )}
        </span>
        <span id={descriptionId} className="text-small text-fg-secondary">
          {description}
        </span>
      </div>
      <Switch
        isOn={checked}
        disabled={disabled}
        label={title}
        describedBy={descriptionId}
        className="shrink-0"
        onChange={onChange}
      >
        <span className="w-8 text-start text-small text-fg-secondary">{stateText}</span>
      </Switch>
    </div>
  );
}
