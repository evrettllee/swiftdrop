import { useCallback, useRef } from 'react';
import { COLOR_TRANSITION_CLASS } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import {
  isSelectLabelOverflowing,
  TruncatedTooltipPanel,
  useTruncatedTooltip,
} from '@/shared/ui/truncated-text';

export type SelectOptionItem<TValue extends string> = {
  value: TValue;
  label: string;
  fullLabel?: string;
};

type SelectTooltipControlProps<TValue extends string> = {
  id: string;
  options: readonly SelectOptionItem<TValue>[];
  value: TValue;
  hasError: boolean;
  errorId: string;
  hasIcon: boolean;
  selectClassName: string;
  onChange: (value: TValue) => void;
};

export function SelectTooltipControl<TValue extends string>({
  id,
  options,
  value,
  hasError,
  errorId,
  hasIcon,
  selectClassName,
  onChange,
}: SelectTooltipControlProps<TValue>) {
  const tooltipId = `${id}-tooltip`;
  const selectRef = useRef<HTMLSelectElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);
  const selected = options.find((option) => option.value === value);
  const tooltipText = selected?.fullLabel ?? selected?.label ?? '';
  const measureOverflow = useCallback(
    (element: HTMLSelectElement) => isSelectLabelOverflowing(element, tooltipText),
    [tooltipText],
  );
  const tooltip = useTruncatedTooltip({
    text: tooltipText,
    triggerRef: selectRef,
    panelRef,
    measureOverflow,
  });
  const describedBy = [hasError ? errorId : null, tooltip.isOpen ? tooltipId : null]
    .filter((part): part is string => part !== null)
    .join(' ');

  return (
    <>
      <select
        ref={selectRef}
        id={id}
        value={value}
        aria-invalid={hasError}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        onChange={(event) => {
          const option = options.find((item) => item.value === event.target.value);
          tooltip.closeNow();
          if (option !== undefined) {
            onChange(option.value);
          }
        }}
        onPointerEnter={(event) => tooltip.onTriggerPointerEnter(event.pointerType)}
        onPointerLeave={tooltip.onTriggerPointerLeave}
        onPointerDown={tooltip.onTriggerPointerDown}
        className={joinClassNames(
          'h-11 w-full min-w-0 cursor-pointer appearance-none rounded-sm border bg-surface pe-10 text-body text-fg shadow-sm hover:bg-surface-muted',
          hasError ? 'border-danger' : 'border-border focus:border-accent',
          COLOR_TRANSITION_CLASS,
          hasIcon ? 'ps-10' : 'ps-3',
          selectClassName,
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} aria-label={option.fullLabel}>
            {option.label}
          </option>
        ))}
      </select>
      <TruncatedTooltipPanel
        tooltipId={tooltipId}
        text={tooltipText}
        panelRef={panelRef}
        tooltip={tooltip}
      />
    </>
  );
}
