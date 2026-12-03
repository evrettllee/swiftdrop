import { REVIEW_COMMENT_MAX_LENGTH, REVIEW_RATING_BOUNDS } from '@/shared/api';

export const ORDER_REVIEW_TEXTS = {
  FORM_TITLE: 'Оцените доставку',
  FORM_SUBTITLE: 'Отзыв попадёт в рейтинг курьера.',
  RATING_GROUP_LABEL: 'Оценка доставки от 1 до 5',
  ratingOption: (rating: number): string => `${rating} из ${REVIEW_RATING_BOUNDS.MAX}`,
  ratingSelected: (rating: number): string => `Выбрано: ${rating} из ${REVIEW_RATING_BOUNDS.MAX}`,
  ratingValue: (rating: number): string => `${rating} из ${REVIEW_RATING_BOUNDS.MAX}`,
  COMMENT_LABEL: 'Комментарий (необязательно)',
  COMMENT_PLACEHOLDER: 'Расскажите, как прошла доставка',
  counter: (length: number, max: number): string => `${length} / ${max}`,
  SUBMIT: 'Отправить отзыв',
  RATING_REQUIRED: `Выберите оценку от ${REVIEW_RATING_BOUNDS.MIN} до ${REVIEW_RATING_BOUNDS.MAX}`,
  COMMENT_TOO_LONG: `Комментарий должен содержать не больше ${REVIEW_COMMENT_MAX_LENGTH} символов`,
  COMMENT_FORBIDDEN_CHARACTER: 'Комментарий содержит недопустимые символы',
  SUBMIT_FAILED: 'Не удалось отправить отзыв. Попробуйте ещё раз',
  SUBMIT_SUCCESS: 'Отзыв отправлен',
  READONLY_TITLE: 'Ваш отзыв',
  readonlyRatingLabel: (rating: number): string =>
    `Оценка: ${rating} из ${REVIEW_RATING_BOUNDS.MAX}`,
  NO_COMMENT: 'Оценка без комментария',
} as const;
