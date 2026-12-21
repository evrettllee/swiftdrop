import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useId,
  useRef,
} from 'react';
import { createPortal } from 'react-dom';
import { joinClassNames } from '@/shared/lib/class-names';
import { isTextOverflowing, TEXT_TOOLTIP_PANEL_CLASS } from './overflow';
import { type TruncatedTooltipState, useTruncatedTooltip } from './useTruncatedTooltip';

type TruncatedTag = 'span' | 'p' | 'div' | 'h1' | 'h2' | 'h3' | 'dd' | 'li';

export type TruncatedTextProps = {
  text: string;
  as?: TruncatedTag;
  id?: string;
  tabIndex?: number;
  multiline?: boolean;
  className?: string;
  children?: ReactNode;
};

const HIDDEN_STYLE: CSSProperties = {
  top: 0,
  left: 0,
  opacity: 0,
  visibility: 'hidden',
};

export function TruncatedTooltipPanel({
  tooltipId,
  text,
  panelRef,
  tooltip,
}: {
  tooltipId: string;
  text: string;
  panelRef: RefObject<HTMLSpanElement | null>;
  tooltip: TruncatedTooltipState;
}): ReactNode {
  const portalTarget =
    tooltip.placement?.portalTarget ?? (typeof document === 'undefined' ? null : document.body);

  if (!tooltip.isOpen || portalTarget === null || text === '') {
    return null;
  }

  const style: CSSProperties =
    tooltip.placement === null
      ? HIDDEN_STYLE
      : { top: tooltip.placement.top, left: tooltip.placement.left, opacity: 1 };

  return createPortal(
    <span
      ref={panelRef}
      id={tooltipId}
      role="tooltip"
      style={style}
      className={TEXT_TOOLTIP_PANEL_CLASS}
      onPointerEnter={tooltip.onPanelPointerEnter}
      onPointerLeave={tooltip.onPanelPointerLeave}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {text}
    </span>,
    portalTarget,
  );
}

export function TruncatedText({
  text,
  as: Tag = 'span',
  id,
  tabIndex,
  multiline = false,
  className = '',
  children,
}: TruncatedTextProps): ReactNode {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);
  const measureOverflow = useCallback(
    (element: HTMLElement) => isTextOverflowing(element, multiline),
    [multiline],
  );
  const tooltip = useTruncatedTooltip({ text, triggerRef, panelRef, measureOverflow });
  const classes = multiline ? className : joinClassNames('truncate', className);
  const commonProps = {
    id,
    tabIndex,
    'aria-describedby': tooltip.isOpen ? tooltipId : undefined,
    className: classes,
    onPointerEnter: (event: { pointerType: string }) =>
      tooltip.onTriggerPointerEnter(event.pointerType),
    onPointerLeave: tooltip.onTriggerPointerLeave,
    onPointerDown: tooltip.onTriggerPointerDown,
  };
  const content = children ?? text;

  return (
    <>
      <Tag
        ref={(node: HTMLElement | null) => {
          triggerRef.current = node;
        }}
        {...commonProps}
      >
        {content}
      </Tag>
      <TruncatedTooltipPanel
        tooltipId={tooltipId}
        text={text}
        panelRef={panelRef}
        tooltip={tooltip}
      />
    </>
  );
}
