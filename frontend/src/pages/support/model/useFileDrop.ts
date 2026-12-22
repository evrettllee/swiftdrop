import { type DragEvent, useRef, useState } from 'react';

const FILE_DRAG_TYPE = 'Files';

function hasFiles(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer.types).includes(FILE_DRAG_TYPE);
}

export function useFileDrop(disabled: boolean, onDropFiles: (files: readonly File[]) => void) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);

  function onDragEnter(event: DragEvent<HTMLElement>): void {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    if (!disabled) setIsDragging(true);
  }

  function onDragOver(event: DragEvent<HTMLElement>): void {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
  }

  function onDragLeave(event: DragEvent<HTMLElement>): void {
    if (!hasFiles(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  }

  function onDrop(event: DragEvent<HTMLElement>): void {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (disabled || event.dataTransfer.files.length === 0) return;
    onDropFiles(Array.from(event.dataTransfer.files));
  }

  return {
    isDragging: isDragging && !disabled,
    dragHandlers: { onDragEnter, onDragOver, onDragLeave, onDrop },
  };
}
