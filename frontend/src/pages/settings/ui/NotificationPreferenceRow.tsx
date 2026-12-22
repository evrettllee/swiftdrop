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
  icon: Icon;
  onChange: (nextValue: boolean) => void;
};

export function NotificationPreferenceRow({
  title,
  description,
  checked,
  disabled = false,
  icon: LeadingIcon,
  onChange,
}: NotificationPreferenceRowProps): ReactNode {
  const descriptionId = useId();
  const stateText = checked ? SETTINGS_PAGE_TEXTS.SWITCH_ON : SETTINGS_PAGE_TEXTS.SWITCH_OFF;

  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 gap-y-0.5">
        <span className="flex h-5 w-5 items-center justify-center text-fg-secondary">
          <LeadingIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
        </span>
        <span className="text-small font-semibold leading-5 text-fg">{title}</span>
        <span id={descriptionId} className="col-start-2 text-small text-fg-secondary">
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
