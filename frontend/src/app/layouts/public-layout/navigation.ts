import { DESKTOP_MEDIA_QUERY, UI_TEXTS } from '@/shared/config';
import { APP_ROUTES, LANDING_SECTION_ID, type LandingSectionId } from '@/shared/routes';

export const PUBLIC_MOBILE_MENU_ID = 'public-mobile-menu';
export const PUBLIC_DESKTOP_MEDIA_QUERY = DESKTOP_MEDIA_QUERY;

export const PUBLIC_CHROME_TEXTS = {
  NAV_LABEL: 'Разделы страницы',
  SIGN_IN: UI_TEXTS.SIGN_IN,
  SIGN_UP: UI_TEXTS.SIGN_UP,
  PROFILE: UI_TEXTS.PROFILE,
  OPEN_MENU: 'Открыть меню',
  CLOSE_MENU: 'Закрыть меню',
  ORDER: 'Оформить заказ',
  FOOTER_TAGLINE: 'Курьерская доставка по городу с отслеживанием на карте.',
  COPYRIGHT_SIGN: '©',
  COPYRIGHT_OWNER: 'SwiftDrop',
} as const;

export const PUBLIC_NAV_ITEMS: readonly { id: LandingSectionId; label: string }[] = [
  { id: LANDING_SECTION_ID.CALCULATOR, label: 'Расчёт' },
  { id: LANDING_SECTION_ID.HOW_IT_WORKS, label: 'Как это работает' },
  { id: LANDING_SECTION_ID.TRACKING, label: 'Отслеживание' },
  { id: LANDING_SECTION_ID.FEATURES, label: 'Возможности' },
  { id: LANDING_SECTION_ID.FAQ, label: 'Вопросы' },
];

export type PublicFooterLink = {
  label: string;
  showOnMobile: boolean;
} & (
  | { anchor: LandingSectionId; route?: never; startsOrder?: never }
  | { route: string; anchor?: never; startsOrder?: never }
  | { startsOrder: true; anchor?: never; route?: never }
);

export type PublicFooterGroup = {
  title: string;
  links: readonly PublicFooterLink[];
};

export const PUBLIC_FOOTER_GROUPS: readonly PublicFooterGroup[] = [
  {
    title: 'Сервис',
    links: [
      { label: 'Расчёт стоимости', anchor: LANDING_SECTION_ID.CALCULATOR, showOnMobile: true },
      { label: 'Как это работает', anchor: LANDING_SECTION_ID.HOW_IT_WORKS, showOnMobile: true },
      { label: 'Отслеживание', anchor: LANDING_SECTION_ID.TRACKING, showOnMobile: false },
      { label: 'Возможности', anchor: LANDING_SECTION_ID.FEATURES, showOnMobile: false },
    ],
  },
  {
    title: 'Аккаунт',
    links: [
      { label: UI_TEXTS.SIGN_IN, route: APP_ROUTES.AUTH, showOnMobile: false },
      { label: PUBLIC_CHROME_TEXTS.ORDER, startsOrder: true, showOnMobile: false },
      { label: 'Вопросы', anchor: LANDING_SECTION_ID.FAQ, showOnMobile: true },
    ],
  },
  {
    title: 'Документы',
    links: [
      { label: UI_TEXTS.TERMS_TITLE, route: APP_ROUTES.TERMS, showOnMobile: true },
      { label: UI_TEXTS.PRIVACY_TITLE, route: APP_ROUTES.PRIVACY, showOnMobile: true },
    ],
  },
];
