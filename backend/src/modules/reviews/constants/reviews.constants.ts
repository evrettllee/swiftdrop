import {
  ORDER_ID_INVALID_MESSAGE,
  ORDER_NOT_FOUND_MESSAGE,
} from '@/common/constants/orders.constants';
import {
  REVIEW_FIELD_LENGTH,
  REVIEW_RATING_BOUNDS,
} from '@/common/constants/field-lengths.constants';
import { ORDER_ID_ROUTE_PARAM } from '@/modules/orders/constants/orders.constants';

const REVIEW_PATH = `${ORDER_ID_ROUTE_PARAM}/review`;

export const CLIENT_ORDER_REVIEW_ROUTES = {
  BASE: 'orders',
  CREATE: REVIEW_PATH,
  BY_ORDER: REVIEW_PATH,
} as const;

export const COURIER_REVIEWS_ROUTES = {
  BASE: 'couriers/me/reviews',
} as const;

export const REVIEWS_PAGE_SIZE_DEFAULT = 20;
export const REVIEW_EDIT_WINDOW_HOURS = 24;

export const REVIEWS_SORT_KEY = {
  CREATED_AT: 'createdAt',
  RATING: 'rating',
} as const;

export const REVIEWS_VALIDATION_MESSAGES = {
  RATING_INVALID: `Выберите оценку от ${REVIEW_RATING_BOUNDS.MIN} до ${REVIEW_RATING_BOUNDS.MAX}`,
  RATING_FILTER_INVALID: `Фильтр оценки: от ${REVIEW_RATING_BOUNDS.MIN} до ${REVIEW_RATING_BOUNDS.MAX}`,
  COMMENT_INVALID: 'Комментарий должен быть текстом',
  COMMENT_TOO_LONG: `Комментарий должен содержать не больше ${REVIEW_FIELD_LENGTH.COMMENT} символов`,
  COMMENT_FORBIDDEN_CHARACTER: 'Комментарий содержит недопустимые символы',
} as const;

export const REVIEWS_ERROR_MESSAGES = {
  ORDER_NOT_FOUND: ORDER_NOT_FOUND_MESSAGE,
  REVIEW_NOT_FOUND: 'Отзыв по этому заказу не найден',
  ORDER_NOT_DELIVERED: 'Оставить отзыв можно только после доставки заказа',
  COURIER_NOT_ASSIGNED: 'Невозможно оставить отзыв без назначенного курьера',
  ALREADY_REVIEWED: 'Отзыв по этому заказу уже отправлен',
  EDIT_WINDOW_EXPIRED: `Редактировать или удалить отзыв можно только в течение ${REVIEW_EDIT_WINDOW_HOURS} часов после создания`,
  ORDER_ID_INVALID: ORDER_ID_INVALID_MESSAGE,
} as const;
