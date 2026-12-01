import { type FocusEvent, type ReactNode, useCallback, useId, useState } from 'react';
import { joinClassNames } from '@/shared/lib/class-names';
import { useEscapeKey } from '@/shared/lib/dom';

type TooltipProps = {
  content: string;
  enabled?: boolean;
  className?: string;
  children: ReactNode;
};

const PANEL_CLASS =
  'pointer-events-none absolute start-full top-1/2 z-30 ms-2.5 -translate-y-1/2 rounded-md border border-border-elevated bg-surface-elevated px-3 py-2 text-small leading-snug font-normal whitespace-nowrap text-fg shadow-lg transition-opacity duration-150 ease-in-out motion-reduce:transition-none';

function isFocusVisibleTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  try {
    return target.matches(':focus-visible');
  } catch {
    return true;
  }
}

export function Tooltip({
  content,
  enabled = true,
  className = '',
  children,
}: TooltipProps): ReactNode {
  const tooltipId = useId();
  const [isOpen, setIsOpen] = useState(false);

  const close = useCallback(() => setIsOpen(false), []);

  useEscapeKey(close, enabled && isOpen);

  function handleFocus(event: FocusEvent<HTMLSpanElement>): void {
    if (isFocusVisibleTarget(event.target)) {
      setIsOpen(true);
    }
  }

  return (
    <span
      className={joinClassNames('relative inline-flex', className)}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={close}
      onFocus={handleFocus}
      onBlur={close}
    >
      {children}
      {enabled && isOpen ? (
        <span id={tooltipId} role="tooltip" className={PANEL_CLASS}>
          {content}
        </span>
      ) : null}
    </span>
  );
}
