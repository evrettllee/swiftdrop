import { MS_PER_HOUR } from '@/common/constants/time.constants';
import { REVIEW_EDIT_WINDOW_HOURS } from '../constants/reviews.constants';
import { isWithinReviewWindow } from './review-window';

describe('isWithinReviewWindow', () => {
  const createdAt = new Date('2026-10-12T12:00:00.000Z');
  const windowMs = REVIEW_EDIT_WINDOW_HOURS * MS_PER_HOUR;

  it('should return true inside the 24-hour edit window and at the exact boundary', () => {
    expect(isWithinReviewWindow(createdAt, new Date(createdAt.getTime() + MS_PER_HOUR))).toBe(true);
    expect(isWithinReviewWindow(createdAt, new Date(createdAt.getTime() + windowMs))).toBe(true);
  });

  it('should return false once the 24-hour edit window has elapsed', () => {
    expect(isWithinReviewWindow(createdAt, new Date(createdAt.getTime() + windowMs + 1))).toBe(
      false,
    );
  });
});
