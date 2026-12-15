import { APP_ROUTES } from './app-routes';
import { AUTH_TAB, AUTH_TAB_QUERY_PARAM } from './auth-tab';

export const LANDING_SECTION_ID = {
  TOP: 'top',
  CALCULATOR: 'calc',
  HOW_IT_WORKS: 'how',
  TRACKING: 'tracking',
  FEATURES: 'features',
  FAQ: 'faq',
  CTA: 'cta',
} as const;

export type LandingSectionId = (typeof LANDING_SECTION_ID)[keyof typeof LANDING_SECTION_ID];

export const LANDING_SIGN_UP_ROUTE = `${APP_ROUTES.AUTH}?${AUTH_TAB_QUERY_PARAM}=${AUTH_TAB.REGISTER}`;

export function getLandingSectionPath(sectionId: LandingSectionId): string {
  return `${APP_ROUTES.HOME}#${sectionId}`;
}
