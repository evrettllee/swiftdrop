import { type CSSProperties, type RefObject, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { AddressSuggestion } from '@/shared/api';
import { ADDRESS_FIELD_TEXTS } from './address-field';
import { SuggestionOptionRow } from './SuggestionOptionRow';
import { useSuggestionsPosition } from './useSuggestionsPosition';

type AddressSuggestionsProps = {
  listboxId: string;
  label: string;
  currentValue: string;
  suggestions: AddressSuggestion[];
  activeIndex: number;
  activationMode: 'keyboard' | 'pointer' | null;
  isListShown: boolean;
  anchorRef: RefObject<HTMLInputElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  getOptionId: (index: number) => string;
  onSelect: (suggestion: AddressSuggestion) => void;
  onActivate: (index: number) => void;
};

const HIDDEN_STYLE: CSSProperties = {
  top: 0,
  left: 0,
  visibility: 'hidden',
};

export function AddressSuggestions({
  listboxId,
  label,
  currentValue,
  suggestions,
  activeIndex,
  activationMode,
  isListShown,
  anchorRef,
  panelRef,
  getOptionId,
  onSelect,
  onActivate,
}: AddressSuggestionsProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const normalizedCurrent = currentValue.trim().toLowerCase();
  const contentKey = isListShown ? suggestions.map((item) => item.id).join('|') : 'empty';
  const position = useSuggestionsPosition(true, contentKey, anchorRef, panelRef);

  useEffect(() => {
    if (activationMode === 'keyboard' && activeIndex >= 0 && listRef.current !== null) {
      const option = listRef.current.children.item(activeIndex);
      if (option instanceof HTMLElement) {
        option.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [activeIndex, activationMode]);

  const portalTarget = position?.portalTarget ?? null;
  const style: CSSProperties =
    position === null
      ? HIDDEN_STYLE
      : {
          top: position.top,
          left: position.left,
          width: position.width,
          maxHeight: position.maxHeight,
        };

  const panelNode = (
    <div
      ref={panelRef}
      style={style}
      data-placement={position?.direction}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
      className="fixed z-30 overflow-x-hidden overflow-y-auto overscroll-contain rounded-md border border-border-elevated bg-surface-elevated py-1 text-fg shadow-lg"
    >
      {isListShown ? (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="divide-y divide-border"
        >
          {suggestions.map((suggestion, index) => (
            <SuggestionOptionRow
              key={suggestion.id}
              optionId={getOptionId(index)}
              suggestion={suggestion}
              isActive={index === activeIndex}
              isSelected={
                normalizedCurrent !== '' &&
                suggestion.name.trim().toLowerCase() === normalizedCurrent
              }
              isKeyboardActive={index === activeIndex && activationMode === 'keyboard'}
              onSelect={() => onSelect(suggestion)}
              onActivate={() => onActivate(index)}
            />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-small text-fg-secondary">{ADDRESS_FIELD_TEXTS.NO_RESULTS}</p>
      )}
    </div>
  );

  return portalTarget === null ? panelNode : createPortal(panelNode, portalTarget);
}
