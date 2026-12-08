import {
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { joinClassNames } from '@/shared/lib/class-names';
import { useEscapeKey } from '@/shared/lib/dom';
import { useTooltipPosition } from './useTooltipPosition';

type TooltipProps = {
  content: string;
  enabled?: boolean;
  className?: string;
  children: ReactNode;
};

const PANEL_CLASS =
  'pointer-events-none fixed z-50 rounded-md border border-border-elevated bg-surface-elevated px-3 py-2 text-small leading-snug font-normal whitespace-nowrap text-fg shadow-lg transition-opacity duration-150 ease-in-out motion-reduce:transition-none';

const HIDDEN_STYLE: CSSProperties = {
  top: 0,
  left: 0,
  opacity: 0,
  visibility: 'hidden',
};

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
  const triggerRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const isActive = enabled && isOpen;
  const close = useCallback(() => setIsOpen(false), []);
  const placement = useTooltipPosition(isActive, content, triggerRef, panelRef);

  useEscapeKey(close, isActive);

  function handleFocus(event: FocusEvent<HTMLSpanElement>): void {
    if (isFocusVisibleTarget(event.target)) {
      setIsOpen(true);
    }
  }

  const portalTarget =
    placement?.portalTarget ?? (typeof document === 'undefined' ? null : document.body);
  const style: CSSProperties =
    placement === null ? HIDDEN_STYLE : { top: placement.top, left: placement.left, opacity: 1 };

  return (
    <span
      ref={triggerRef}
      className={joinClassNames('inline-flex', className)}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={close}
      onFocus={handleFocus}
      onBlur={close}
    >
      {children}
      {isActive && portalTarget !== null
        ? createPortal(
            <span
              ref={panelRef}
              id={tooltipId}
              role="tooltip"
              style={style}
              className={PANEL_CLASS}
            >
              {content}
            </span>,
            portalTarget,
          )
        : null}
    </span>
  );
}
