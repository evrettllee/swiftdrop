import { DotsThreeIcon } from '@phosphor-icons/react';
import { Fragment, type Ref, useRef, useState } from 'react';
import { COLOR_TRANSITION_CLASS, ICON_SIZE } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { POPOVER_ALIGN, POPOVER_KIND, Popover, type PopoverAlign } from '@/shared/ui/popover';
import type { ActionMenuGroup } from './action-menu-types';
import { ActionMenuRow } from './ActionMenuRow';

type ActionMenuProps = {
  label: string;
  groups: readonly ActionMenuGroup[];
  align?: PopoverAlign;
  isBusy?: boolean;
  triggerClassName?: string;
};

const TRIGGER_BASE_CLASS =
  'relative z-10 grid size-11 shrink-0 place-items-center rounded-md text-fg-secondary hover:bg-selected hover:text-fg disabled:cursor-not-allowed disabled:opacity-60';

function assignButtonRef(ref: Ref<HTMLButtonElement>, node: HTMLButtonElement | null): void {
  if (typeof ref === 'function') {
    ref(node);
    return;
  }

  if (ref !== null && ref !== undefined) {
    ref.current = node;
  }
}

export function ActionMenu({
  label,
  groups,
  align = POPOVER_ALIGN.END,
  isBusy = false,
  triggerClassName = '',
}: ActionMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerElementRef = useRef<HTMLButtonElement | null>(null);
  const visibleGroups = groups.filter((group) => group.length > 0);

  if (visibleGroups.length === 0) {
    return null;
  }

  function handleActionSelect(onSelect?: () => void): void {
    setIsOpen(false);
    triggerElementRef.current?.focus({ preventScroll: true });
    onSelect?.();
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
          ref={(node) => {
            triggerElementRef.current = node;
            assignButtonRef(props.ref, node);
          }}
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
            <ActionMenuRow
              key={item.id}
              item={item}
              onLinkSelect={() => setIsOpen(false)}
              onActionSelect={handleActionSelect}
            />
          ))}
        </Fragment>
      ))}
    </Popover>
  );
}
