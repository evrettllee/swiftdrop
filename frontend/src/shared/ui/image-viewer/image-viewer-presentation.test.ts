import { expect, test } from '@playwright/test';
import {
  clampGalleryIndex,
  getImageViewerPresentation,
  IMAGE_VIEWER_SHAPE,
  resolveGalleryStep,
  resolveViewerItems,
} from './image-viewer-presentation';

test('should keep rectangular unclipped contain styles when viewer shape is original', () => {
  const presentation = getImageViewerPresentation(IMAGE_VIEWER_SHAPE.ORIGINAL, true);

  expect(presentation.frameClass).not.toContain('rounded-full');
  expect(presentation.skeletonClass).toContain('rounded-lg');
  expect(presentation.imageClass).toContain('object-contain');
  expect(presentation.imageClass).toContain('rounded-lg');
  expect(presentation.imageClass).not.toContain('rounded-full');
  expect(presentation.imageClass).not.toContain('object-cover');
  expect(presentation.imageClass).toContain('opacity-100');
});

test('should reserve gallery control clearance for multi-photo original viewer only', () => {
  const gallery = getImageViewerPresentation(IMAGE_VIEWER_SHAPE.ORIGINAL, true, true);
  const circle = getImageViewerPresentation(IMAGE_VIEWER_SHAPE.CIRCLE, true, true);

  expect(gallery.imageClass).toContain('lg:max-w-[calc(100vw-11rem');
  expect(circle.frameClass).toContain('rounded-full');
  expect(circle.imageClass).not.toContain('lg:max-w-[calc(100vw-11rem');
});

test('should enforce responsive 1:1 circular clipping and contrast framing when viewer shape is circle', () => {
  const loaded = getImageViewerPresentation(IMAGE_VIEWER_SHAPE.CIRCLE, true);
  const loading = getImageViewerPresentation(IMAGE_VIEWER_SHAPE.CIRCLE, false);

  expect(loaded.frameClass).toContain('aspect-square');
  expect(loaded.frameClass).toContain('overflow-hidden');
  expect(loaded.frameClass).toContain('rounded-full');
  expect(loaded.frameClass).toContain('bg-field');
  expect(loaded.frameClass).toContain('ring-fg/20');
  expect(loaded.skeletonClass).toContain('rounded-full');
  expect(loaded.imageClass).toContain('object-cover');
  expect(loading.imageClass).toContain('opacity-0');
});

test('should clamp gallery indices and resolve items cleanly', () => {
  expect(clampGalleryIndex(-2, 5)).toBe(0);
  expect(clampGalleryIndex(8, 5)).toBe(4);
  expect(resolveGalleryStep(0, 5, -1)).toBe(0);
  expect(resolveGalleryStep(4, 5, 1)).toBe(4);
  expect(resolveGalleryStep(1, 5, 1)).toBe(2);
  expect(resolveViewerItems('/a.jpg', 'A')).toEqual([{ src: '/a.jpg', alt: 'A' }]);
  expect(resolveViewerItems(null, 'A', [{ src: '/1.jpg' }, { src: '' }])).toEqual([
    { src: '/1.jpg' },
  ]);
});
