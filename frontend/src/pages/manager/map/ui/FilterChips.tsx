import { type KeyboardEvent, useEffect, useRef } from 'react';
import { COLOR_TRANSITION_CLASS } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import {
  getHorizontalFadeStyle,
  scrollItemIntoHorizontalView,
  useHorizontalOverflow,
} from '@/shared/lib/dom';
import type { MapFilter } from '../config/map';
import { FILTER_LABELS, MANAGER_MAP_TEXTS as TEXTS } from '../config/texts';
import { type FilterChip, nextRadioIndex } from '../lib/courier-state';

type FilterChipsProps = {
  chips: readonly FilterChip[];
  filter: MapFilter | null;
  onChange: (filter: MapFilter | null) => void;
};

export function FilterChips({ chips, filter, onChange }: FilterChipsProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const refreshKey = chips.map((chip) => `${chip.filter ?? 'all'}:${chip.count}`).join(',');
  const overflowState = useHorizontalOverflow(groupRef, true, refreshKey);
  const fadeStyle = getHorizontalFadeStyle(overflowState);

  useEffect(() => {
    const group = groupRef.current;
    const selectedIndex = chips.findIndex((chip) => chip.filter === filter);
    const selectedButton = selectedIndex >= 0 ? buttonRefs.current[selectedIndex] : null;

    if (group !== null && selectedButton !== null) {
      scrollItemIntoHorizontalView(group, selectedButton);
    }
  }, [chips, filter]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const nextIndex = nextRadioIndex(event.key, index, chips.length);

    if (nextIndex !== null) {
      event.preventDefault();
      onChange(chips[nextIndex].filter);
      const nextButton = buttonRefs.current[nextIndex];
      if (groupRef.current !== null && nextButton !== null) {
        scrollItemIntoHorizontalView(groupRef.current, nextButton);
      }
      nextButton?.focus();
    }
  }

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={TEXTS.FILTERS_LABEL}
      style={fadeStyle}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
    >
      {chips.map((chip, index) => {
        const isSelected = chip.filter === filter;
        const label = chip.filter === null ? TEXTS.ALL : FILTER_LABELS[chip.filter];

        return (
          <button
            key={chip.filter ?? 'all'}
            ref={(node) => {
              buttonRefs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(chip.filter)}
            onFocus={(event) => {
              if (groupRef.current !== null) {
                scrollItemIntoHorizontalView(groupRef.current, event.currentTarget);
              }
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={joinClassNames(
              'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-3 text-small whitespace-nowrap lg:min-h-9',
              COLOR_TRANSITION_CLASS,
              isSelected
                ? 'border-accent bg-selected font-semibold text-accent'
                : 'border-border bg-surface text-fg hover:bg-surface-muted',
            )}
          >
            {label}
            <span className="font-normal text-fg-secondary tabular-nums">{chip.count}</span>
          </button>
        );
      })}
    </div>
  );
}
