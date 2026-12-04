import { expect, test } from '@playwright/test';
import { getImageViewerPresentation, IMAGE_VIEWER_SHAPE } from './image-viewer-presentation';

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
