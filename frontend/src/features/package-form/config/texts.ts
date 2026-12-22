export const PACKAGE_TEXTS = {
  WEIGHT: 'Вес',
  FRAGILE: 'Хрупкая посылка',
  FRAGILE_DESCRIPTION: 'Требует бережной перевозки. Может повлиять на стоимость доставки.',
  UNIT_KG: 'кг',
  UNIT_CM: 'см',
} as const;

export const PACKAGE_ERRORS = {
  REQUIRED: 'Заполните поле',
  NOT_NUMBER: 'Нужно число',
  NOT_WHOLE: 'Только целое',
  NOT_POSITIVE: 'Больше нуля',
} as const;
