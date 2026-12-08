import { MS_PER_HOUR } from '@/common/constants/time.constants';
import { REVIEW_EDIT_WINDOW_HOURS } from '../constants/reviews.constants';

const REVIEW_EDIT_WINDOW_MS = REVIEW_EDIT_WINDOW_HOURS * MS_PER_HOUR;

export function isWithinReviewWindow(createdAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - createdAt.getTime() <= REVIEW_EDIT_WINDOW_MS;
}
