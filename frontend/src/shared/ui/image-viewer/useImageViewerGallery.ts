import { type TouchEvent, useEffect, useRef, useState } from 'react';
import {
  clampGalleryIndex,
  IMAGE_VIEWER_SHAPE,
  type ImageViewerItem,
  type ImageViewerShape,
  resolveGalleryStep,
  resolveViewerItems,
} from './image-viewer-presentation';

const SWIPE_MIN_DISTANCE_PX = 40;
const SWIPE_DIRECTION_RATIO = 1.2;

function useTouchSwipe(hasGallery: boolean, onStep: (delta: number) => void) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  function onTouchStart(event: TouchEvent<HTMLDivElement>): void {
    if (!hasGallery || event.touches.length !== 1) {
      return;
    }
    const touch = event.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>): void {
    if (!hasGallery || touchStartRef.current === null || event.changedTouches.length !== 1) {
      return;
    }
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (
      Math.abs(dx) >= SWIPE_MIN_DISTANCE_PX &&
      Math.abs(dx) > Math.abs(dy) * SWIPE_DIRECTION_RATIO
    ) {
      onStep(dx < 0 ? 1 : -1);
    }
  }

  return { onTouchStart, onTouchEnd };
}

function useGalleryKeyboard(enabled: boolean, onStep: (delta: number) => void): void {
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        onStep(event.key === 'ArrowLeft' ? -1 : 1);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onStep]);
}

export function useImageViewerGallery(
  isOpen: boolean,
  src: string | null,
  alt: string,
  shape: ImageViewerShape,
  items?: readonly ImageViewerItem[],
  initialIndex = 0,
) {
  const resolvedItems = resolveViewerItems(src, alt, items);
  const hasGallery = shape === IMAGE_VIEWER_SHAPE.ORIGINAL && resolvedItems.length > 1;
  const effectiveOpen = isOpen && resolvedItems.length > 0;
  const sessionKey = effectiveOpen
    ? `${initialIndex}|${resolvedItems.map((item) => item.src).join(',')}`
    : 'closed';
  const [navState, setNavState] = useState<{ key: string; index: number }>({
    key: 'closed',
    index: 0,
  });
  const currentIndex = clampGalleryIndex(
    hasGallery ? (navState.key === sessionKey ? navState.index : initialIndex) : 0,
    resolvedItems.length,
  );

  function stepGallery(delta: number): void {
    if (hasGallery) {
      setNavState({
        key: sessionKey,
        index: resolveGalleryStep(currentIndex, resolvedItems.length, delta),
      });
    }
  }

  useGalleryKeyboard(effectiveOpen && hasGallery, stepGallery);
  const touch = useTouchSwipe(hasGallery, stepGallery);

  return {
    effectiveOpen,
    hasGallery,
    currentIndex,
    total: resolvedItems.length,
    activeItem: resolvedItems[currentIndex] ?? null,
    stepGallery,
    ...touch,
  };
}
