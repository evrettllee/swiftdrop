import {
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { SPLIT_PANEL_WIDTH } from '../config/map';
import { clampSplitPanelWidth } from '../lib/workspace-preferences';

type DragState = { startX: number; startWidth: number; pointerId: number };

const KEY_STEPS = new Map<string, (w: number, step: number) => number>([
  ['ArrowLeft', (w, step) => w - step],
  ['ArrowRight', (w, step) => w + step],
  ['Home', () => SPLIT_PANEL_WIDTH.MIN],
  ['End', () => SPLIT_PANEL_WIDTH.MAX],
]);

function useContainerWidth(containerRef: RefObject<HTMLDivElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null || typeof ResizeObserver === 'undefined') return undefined;

    const update = () => setWidth(container.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);

    return () => observer.disconnect();
  }, [containerRef]);

  return width;
}

function subscribeDragListeners(
  dragState: DragState,
  containerRef: RefObject<HTMLDivElement | null>,
  setDragWidth: (width: number) => void,
  onEnd: (commit: boolean) => void,
): () => void {
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== dragState.pointerId) return;
    setDragWidth(
      clampSplitPanelWidth(
        dragState.startWidth + (e.clientX - dragState.startX),
        containerRef.current?.clientWidth ?? null,
      ),
    );
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId === dragState.pointerId) onEnd(true);
  };
  const onCancel = (e: PointerEvent) => {
    if (e.pointerId === dragState.pointerId) onEnd(false);
  };

  document.body.style.userSelect = 'none';
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);

  return () => {
    document.body.style.userSelect = '';
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
  };
}

function useSplitPointerDrag(
  containerRef: RefObject<HTMLDivElement | null>,
  width: number,
  onCommitWidth: (width: number, containerWidth: number | null) => void,
) {
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const dragWidthRef = useRef<number | null>(null);
  const onCommitRef = useRef(onCommitWidth);

  useEffect(() => {
    onCommitRef.current = onCommitWidth;
  }, [onCommitWidth]);

  useEffect(() => {
    if (dragState === null) return undefined;

    const updateWidth = (next: number) => {
      dragWidthRef.current = next;
      setDragWidth(next);
    };
    const endDrag = (commit: boolean) => {
      const finalWidth = dragWidthRef.current;
      dragWidthRef.current = null;
      setDragState(null);
      setDragWidth(null);
      if (commit && finalWidth !== null) {
        onCommitRef.current(finalWidth, containerRef.current?.clientWidth ?? null);
      }
    };

    return subscribeDragListeners(dragState, containerRef, updateWidth, endDrag);
  }, [dragState, containerRef]);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragWidthRef.current = width;
      setDragWidth(width);
      setDragState({ startX: e.clientX, startWidth: width, pointerId: e.pointerId });
    },
    [width],
  );

  return { dragWidth, onPointerDown };
}

export function useResizablePanel(
  storedWidth: number,
  onCommitWidth: (width: number, containerWidth: number | null) => void,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerWidth = useContainerWidth(containerRef);
  const resolvedWidth = clampSplitPanelWidth(storedWidth, containerWidth);
  const drag = useSplitPointerDrag(containerRef, resolvedWidth, onCommitWidth);
  const width = clampSplitPanelWidth(drag.dragWidth ?? storedWidth, containerWidth);

  return {
    containerRef,
    width,
    minWidth: SPLIT_PANEL_WIDTH.MIN,
    maxWidth: clampSplitPanelWidth(SPLIT_PANEL_WIDTH.MAX, containerWidth),
    separatorProps: {
      onPointerDown: drag.onPointerDown,
      onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
        const resolver = KEY_STEPS.get(e.key);
        if (resolver === undefined) return;
        e.preventDefault();
        onCommitWidth(
          resolver(width, e.shiftKey ? SPLIT_PANEL_WIDTH.FAST_STEP : SPLIT_PANEL_WIDTH.STEP),
          containerRef.current?.clientWidth ?? null,
        );
      },
    },
  };
}
