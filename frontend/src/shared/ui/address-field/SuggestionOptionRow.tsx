import { CheckIcon } from '@phosphor-icons/react';
import type { AddressSuggestion } from '@/shared/api';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';

type SuggestionOptionRowProps = {
  optionId: string;
  suggestion: AddressSuggestion;
  isActive: boolean;
  isSelected: boolean;
  isKeyboardActive: boolean;
  onSelect: () => void;
  onActivate: () => void;
};

export function SuggestionOptionRow({
  optionId,
  suggestion,
  isActive,
  isSelected,
  isKeyboardActive,
  onSelect,
  onActivate,
}: SuggestionOptionRowProps) {
  const highlighted = isActive || isSelected;

  return (
    <li
      id={optionId}
      role="option"
      aria-selected={highlighted}
      onClick={onSelect}
      onMouseEnter={onActivate}
      className={joinClassNames(
        'flex min-h-11 cursor-pointer items-center justify-between gap-2 py-2.5 pe-4',
        COLOR_TRANSITION_CLASS,
        highlighted
          ? 'border-s-2 border-s-accent bg-selected ps-3.5'
          : 'ps-4 hover:bg-surface-muted',
        isKeyboardActive ? 'outline-2 -outline-offset-2 outline-accent' : '',
      )}
    >
      <div className="flex min-w-0 flex-col">
        <span
          className={joinClassNames(
            'text-body font-semibold',
            highlighted ? 'text-accent' : 'text-fg',
          )}
        >
          {suggestion.name}
        </span>
        <span className="text-small text-fg-secondary">{suggestion.details}</span>
      </div>
      {isSelected ? (
        <CheckIcon
          size={ICON_SIZE.SMALL}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="shrink-0 text-accent"
        />
      ) : null}
    </li>
  );
}
