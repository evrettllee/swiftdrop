import { UI_TEXTS } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import type { LegalDocumentData } from '../model/legal-document';
import { PRIVACY_DATA_SECTIONS } from './privacy-data';
import { PRIVACY_RIGHTS_SECTIONS } from './privacy-rights';

export const PRIVACY_DOCUMENT: LegalDocumentData = {
  title: UI_TEXTS.PRIVACY_TITLE,
  updatedAt: '15 декабря 2026 г.',
  crossLinkPrompt: 'Правила пользования сервисом и оформления заказов изложены в документе:',
  crossLinkLabel: UI_TEXTS.TERMS_TITLE,
  crossLinkTo: APP_ROUTES.TERMS,
  sections: [...PRIVACY_DATA_SECTIONS, ...PRIVACY_RIGHTS_SECTIONS],
};
