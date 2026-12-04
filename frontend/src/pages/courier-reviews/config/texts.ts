import { COURIER_REVIEWS_SORT, type CourierReviewsSort, REVIEW_RATING_BOUNDS } from '@/shared/api';
import { UI_TEXTS } from '@/shared/config';

export const COURIER_REVIEWS_SORTS: readonly CourierReviewsSort[] = [
  COURIER_REVIEWS_SORT.NEWEST,
  COURIER_REVIEWS_SORT.OLDEST,
  COURIER_REVIEWS_SORT.RATING_HIGH,
  COURIER_REVIEWS_SORT.RATING_LOW,
];

export const COURIER_REVIEWS_SORT_LABELS: Record<CourierReviewsSort, string> = {
  [COURIER_REVIEWS_SORT.NEWEST]: 'Сначала новые',
  [COURIER_REVIEWS_SORT.OLDEST]: 'Сначала старые',
  [COURIER_REVIEWS_SORT.RATING_HIGH]: 'Сначала высокие',
  [COURIER_REVIEWS_SORT.RATING_LOW]: 'Сначала низкие',
};

export const COURIER_REVIEWS_TEXTS = {
  BREADCRUMB_LABEL: 'Навигация по разделу',
  BREADCRUMB_PARENT: UI_TEXTS.PROFILE,
  BREADCRUMB_CURRENT: 'Отзывы',
  PAGE_TITLE: 'Отзывы и рейтинг',
  EMPTY_TITLE: 'Пока нет отзывов',
  EMPTY_TEXT: 'Оценки и комментарии клиентов появятся здесь после первых доставок.',
  FILTERED_EMPTY_TITLE: 'Отзывов с такой оценкой нет',
  FILTERED_EMPTY_TEXT: 'Выберите другую оценку или сбросьте фильтр.',
  RESET_FILTER: 'Сбросить фильтр',
  BACK_TO_PROFILE: 'В профиль',
  LOAD_ERROR_TITLE: 'Не удалось загрузить отзывы',
  LOAD_ERROR_FALLBACK: 'Не удалось загрузить отзывы. Попробуйте ещё раз',
  LOAD_MORE_ERROR: 'Не удалось загрузить следующие отзывы. Попробуйте ещё раз',
  RETRY: UI_TEXTS.RETRY,
  SHOW_MORE: 'Показать ещё',
  PRIVACY_NOTE: 'Персональные данные клиентов в отзывах скрыты.',
  NO_COMMENT: 'Оценка без комментария',
  DISTRIBUTION_LABEL: 'Распределение оценок',
  FILTER_GROUP_LABEL: 'Фильтр по оценке',
  FILTER_ALL: 'Все оценки',
  SORT_LABEL: 'Сортировка',
  orderTitle: (orderNumber: string): string => `Заказ ${orderNumber}`,
  basedOn: (formattedCount: string): string => `На основе ${formattedCount}`,
  ratingLabel: (rating: number): string => `Оценка: ${rating} из ${REVIEW_RATING_BOUNDS.MAX}`,
  distributionFilterLabel: (rating: number, count: number): string =>
    `Показать отзывы с оценкой ${rating}: ${count}`,
} as const;
