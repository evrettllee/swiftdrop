import {
  ColumnsIcon,
  type Icon,
  ListBulletsIcon,
  MapTrifoldIcon,
  TableIcon,
} from '@phosphor-icons/react';
import { type KeyboardEvent, useRef } from 'react';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import {
  DESKTOP_WORKSPACE_MODE,
  type DesktopWorkspaceMode,
  MOBILE_WORKSPACE_MODE,
  type MobileWorkspaceMode,
} from '../config/map';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';
import { nextRadioIndex } from '../lib/courier-state';

type ModeOption<T extends string> = {
  value: T;
  label: string;
  icon: Icon;
};

const DESKTOP_OPTIONS: readonly ModeOption<DesktopWorkspaceMode>[] = [
  { value: DESKTOP_WORKSPACE_MODE.SPLIT, label: WORKSPACE_TEXTS.MODE_SPLIT, icon: ColumnsIcon },
  { value: DESKTOP_WORKSPACE_MODE.MAP, label: WORKSPACE_TEXTS.MODE_MAP, icon: MapTrifoldIcon },
  { value: DESKTOP_WORKSPACE_MODE.TABLE, label: WORKSPACE_TEXTS.MODE_TABLE, icon: TableIcon },
];

const MOBILE_OPTIONS: readonly ModeOption<MobileWorkspaceMode>[] = [
  {
    value: MOBILE_WORKSPACE_MODE.MAP,
    label: WORKSPACE_TEXTS.MOBILE_MODE_MAP,
    icon: MapTrifoldIcon,
  },
  {
    value: MOBILE_WORKSPACE_MODE.LIST,
    label: WORKSPACE_TEXTS.MOBILE_MODE_LIST,
    icon: ListBulletsIcon,
  },
];

type WorkspaceModeSwitchProps = {
  isDesktop: boolean;
  desktopMode: DesktopWorkspaceMode;
  mobileMode: MobileWorkspaceMode;
  onDesktopChange: (mode: DesktopWorkspaceMode) => void;
  onMobileChange: (mode: MobileWorkspaceMode) => void;
};

function ModeButtons<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly ModeOption<T>[];
  value: T;
  onChange: (mode: T) => void;
}) {
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = Math.max(
    options.findIndex((item) => item.value === value),
    0,
  );

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const nextIndex = nextRadioIndex(event.key, index, options.length);

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    onChange(options[nextIndex].value);
    buttonsRef.current[nextIndex]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={WORKSPACE_TEXTS.MODE_LABEL}
      className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-1 shadow-sm"
    >
      {options.map((option, index) => {
        const OptionIcon = option.icon;
        const isChecked = option.value === value;

        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonsRef.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isChecked}
            tabIndex={index === activeIndex ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={joinClassNames(
              'inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 py-1.5 text-small whitespace-nowrap lg:min-h-9',
              COLOR_TRANSITION_CLASS,
              isChecked
                ? 'border-accent bg-selected font-semibold text-accent'
                : 'border-transparent text-fg hover:bg-surface-muted',
            )}
          >
            <OptionIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function WorkspaceModeSwitch({
  isDesktop,
  desktopMode,
  mobileMode,
  onDesktopChange,
  onMobileChange,
}: WorkspaceModeSwitchProps) {
  return isDesktop ? (
    <ModeButtons options={DESKTOP_OPTIONS} value={desktopMode} onChange={onDesktopChange} />
  ) : (
    <ModeButtons options={MOBILE_OPTIONS} value={mobileMode} onChange={onMobileChange} />
  );
}
