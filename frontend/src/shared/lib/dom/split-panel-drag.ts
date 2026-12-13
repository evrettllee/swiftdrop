import type { RefObject } from 'react';
import { clampSplitPanelWidth, type SplitPanelBounds } from './split-panel';

export type DragState = { startX: number; startWidth: number; pointerId: number };

export function capturePointer(target: HTMLDivElement, pointerId: number): void {
  try {
    target.setPointerCapture?.(pointerId);
  } catch {
    return;
  }
}

export function subscribeDragListeners(
  dragState: DragState,
  containerRef: RefObject<HTMLDivElement | null>,
  bounds: SplitPanelBounds,
  setDragWidth: (width: number) => void,
  onEnd: (commit: boolean) => void,
): () => void {
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== dragState.pointerId) return;
    setDragWidth(
      clampSplitPanelWidth(
        dragState.startWidth + (e.clientX - dragState.startX),
        containerRef.current?.clientWidth ?? null,
        bounds,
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
