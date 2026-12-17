import { Link } from 'react-router';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { ACTION_MENU_TONE, type ActionMenuItem, type ActionMenuTone } from './action-menu-types';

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

type ActionMenuRowProps = {
  item: ActionMenuItem;
  onLinkSelect: () => void;
  onActionSelect: (onSelect?: () => void) => void;
};

export function ActionMenuRow({ item, onLinkSelect, onActionSelect }: ActionMenuRowProps) {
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
          onLinkSelect();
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
          onActionSelect(item.onSelect);
        }
      }}
    >
      {content}
    </button>
  );
}
