import { DotsThreeIcon, type Icon } from '@phosphor-icons/react';
import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { POPOVER_ALIGN, POPOVER_KIND, Popover, type PopoverAlign } from '@/shared/ui/popover';

export const ACTION_MENU_TONE = {
  DEFAULT: 'default',
  DANGER: 'danger',
} as const;

export type ActionMenuTone = (typeof ACTION_MENU_TONE)[keyof typeof ACTION_MENU_TONE];

export type ActionMenuItem = {
  id: string;
  label: string;
  icon?: Icon;
  tone?: ActionMenuTone;
  disabled?: boolean;
  to?: string;
  onSelect?: () => void;
};

export type ActionMenuGroup = readonly ActionMenuItem[];

type ActionMenuProps = {
  label: string;
  groups: readonly ActionMenuGroup[];
  align?: PopoverAlign;
  isBusy?: boolean;
  triggerClassName?: string;
};

const TRIGGER_BASE_CLASS =
  'relative z-10 grid size-11 shrink-0 place-items-center rounded-md text-fg-secondary hover:bg-selected hover:text-fg disabled:cursor-not-allowed disabled:opacity-60';

const ITEM_BASE_CLASS =
  'flex min-h-11 w-full items-center gap-2.5 px-4 text-start text-small outline-none hover:bg-surface-muted focus-visible:bg-surface-muted disabled:cursor-not-allowed disabled:text-fg-muted disabled:hover:bg-transparent';

function itemToneClass(tone: ActionMenuTone, disabled: boolean): string {
  if (disabled) {
    return 'text-fg-muted';
  }
  return tone === ACTION_MENU_TONE.DANGER ? 'text-danger' : 'text-fg';
}

function iconToneClass(tone: ActionMenuTone, disabled: boolean): string {
  if (disabled) {
    return 'text-fg-muted';
  }
  return tone === ACTION_MENU_TONE.DANGER ? 'text-danger' : 'text-fg-secondary';
}

function ActionMenuEntryRow({ item, onClose }: { item: ActionMenuItem; onClose: () => void }) {
  const tone = item.tone ?? ACTION_MENU_TONE.DEFAULT;
  const disabled = item.disabled ?? false;
  const ItemIcon = item.icon;
  const content = (
    <>
      {ItemIcon === undefined ? null : (
        <ItemIcon
          size={ICON_SIZE.SMALL}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className={joinClassNames('shrink-0', iconToneClass(tone, disabled))}
        />
      )}
      <span>{item.label}</span>
    </>
  );
  const className = joinClassNames(
    ITEM_BASE_CLASS,
    COLOR_TRANSITION_CLASS,
    itemToneClass(tone, disabled),
  );

  if (item.to !== undefined && !disabled) {
    return (
      <Link
        role="menuitem"
        to={item.to}
        className={className}
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className={className}
      onClick={(event) => {
        event.stopPropagation();
        if (!disabled) {
          onClose();
          item.onSelect?.();
        }
      }}
    >
      {content}
    </button>
  );
}

export function ActionMenu({
  label,
  groups,
  align = POPOVER_ALIGN.END,
  isBusy = false,
  triggerClassName = '',
}: ActionMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const visibleGroups = groups.filter((group) => group.length > 0);

  if (visibleGroups.length === 0) {
    return null;
  }

  return (
    <Popover
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      label={label}
      align={align}
      kind={POPOVER_KIND.MENU}
      panelClassName="min-w-52 max-w-64 py-1"
      trigger={(props) => (
        <button
          type="button"
          aria-label={label}
          disabled={isBusy}
          aria-busy={isBusy || undefined}
          {...props}
          onClick={(event) => {
            event.stopPropagation();
            props.onClick();
          }}
          className={joinClassNames(TRIGGER_BASE_CLASS, COLOR_TRANSITION_CLASS, triggerClassName)}
        >
          <DotsThreeIcon size={ICON_SIZE.MEDIUM} weight="bold" aria-hidden="true" />
        </button>
      )}
    >
      {visibleGroups.map((group, groupIndex) => (
        <Fragment key={group.map((item) => item.id).join(':')}>
          {groupIndex === 0 ? null : (
            <div role="separator" className="my-1 border-t border-border" />
          )}
          {group.map((item) => (
            <ActionMenuEntryRow key={item.id} item={item} onClose={() => setIsOpen(false)} />
          ))}
        </Fragment>
      ))}
    </Popover>
  );
}
