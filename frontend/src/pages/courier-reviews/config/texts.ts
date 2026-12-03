import { REVIEW_RATING_BOUNDS } from '@/shared/api';
import { UI_TEXTS } from '@/shared/config';

export const COURIER_REVIEWS_TEXTS = {
  BREADCRUMB_LABEL: 'Навигация по разделу',
  BREADCRUMB_PARENT: UI_TEXTS.PROFILE,
  BREADCRUMB_CURRENT: 'Отзывы',
  PAGE_TITLE: 'Отзывы и рейтинг',
  EMPTY_TITLE: 'Пока нет отзывов',
  EMPTY_TEXT: 'Оценки и комментарии клиентов появятся здесь после первых доставок.',
  BACK_TO_PROFILE: 'В профиль',
  LOAD_ERROR_TITLE: 'Не удалось загрузить отзывы',
  LOAD_ERROR_FALLBACK: 'Не удалось загрузить отзывы. Попробуйте ещё раз',
  LOAD_MORE_ERROR: 'Не удалось загрузить следующие отзывы. Попробуйте ещё раз',
  RETRY: UI_TEXTS.RETRY,
  SHOW_MORE: 'Показать ещё',
  PRIVACY_NOTE: 'Персональные данные клиентов в отзывах скрыты.',
  NO_COMMENT: 'Оценка без комментария',
  orderTitle: (orderNumber: string): string => `Заказ ${orderNumber}`,
  basedOn: (formattedCount: string): string => `На основе ${formattedCount}`,
  ratingLabel: (rating: number): string => `Оценка: ${rating} из ${REVIEW_RATING_BOUNDS.MAX}`,
} as const;
