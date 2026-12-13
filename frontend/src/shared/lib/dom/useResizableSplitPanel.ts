import {
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  clampSplitPanelWidth,
  computeSplitPanelBounds,
  type SplitPanelBounds,
} from './split-panel';
import { capturePointer, type DragState, subscribeDragListeners } from './split-panel-drag';

const KEY_STEPS = new Map<
  string,
  (w: number, step: number, bounds: SplitPanelBounds, containerWidth: number | null) => number
>([
  ['ArrowLeft', (w, step) => w - step],
  ['ArrowRight', (w, step) => w + step],
  ['Home', (_w, _step, bounds, cw) => computeSplitPanelBounds(cw, bounds).minWidth],
  ['End', (_w, _step, bounds, cw) => computeSplitPanelBounds(cw, bounds).maxWidth],
  ['Enter', (_w, _step, bounds) => bounds.defaultWidth],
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

function useSplitPointerDrag(
  containerRef: RefObject<HTMLDivElement | null>,
  width: number,
  bounds: SplitPanelBounds,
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

    return subscribeDragListeners(dragState, containerRef, bounds, updateWidth, endDrag);
  }, [dragState, containerRef, bounds]);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      capturePointer(e.currentTarget, e.pointerId);
      dragWidthRef.current = width;
      setDragWidth(width);
      setDragState({ startX: e.clientX, startWidth: width, pointerId: e.pointerId });
    },
    [width],
  );

  return { dragWidth, isDragging: dragState !== null, onPointerDown };
}

export function useResizableSplitPanel(
  storedWidth: number,
  bounds: SplitPanelBounds,
  onCommitWidth: (width: number, containerWidth: number | null) => void,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerWidth = useContainerWidth(containerRef);
  const resolvedBounds = computeSplitPanelBounds(containerWidth, bounds);
  const resolvedWidth = clampSplitPanelWidth(storedWidth, containerWidth, bounds);
  const drag = useSplitPointerDrag(containerRef, resolvedWidth, bounds, onCommitWidth);
  const width = clampSplitPanelWidth(drag.dragWidth ?? storedWidth, containerWidth, bounds);

  const commit = useCallback(
    (targetWidth: number) => {
      const cw = containerRef.current?.clientWidth ?? null;
      onCommitWidth(clampSplitPanelWidth(targetWidth, cw, bounds), cw);
    },
    [bounds, onCommitWidth],
  );

  return {
    containerRef,
    width,
    minWidth: resolvedBounds.minWidth,
    maxWidth: resolvedBounds.maxWidth,
    isDragging: drag.isDragging,
    separatorProps: {
      onPointerDown: drag.onPointerDown,
      onDoubleClick: () => commit(bounds.defaultWidth),
      onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
        const resolver = KEY_STEPS.get(e.key);
        if (resolver === undefined) return;
        e.preventDefault();
        const cw = containerRef.current?.clientWidth ?? null;
        commit(resolver(width, e.shiftKey ? bounds.fastStep : bounds.step, bounds, cw));
      },
    },
  };
}
