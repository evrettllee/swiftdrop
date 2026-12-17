import { UI_TEXTS } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import type { LegalDocumentData } from '../model/legal-document';
import { TERMS_DELIVERY_SECTIONS } from './terms-delivery';
import { TERMS_GENERAL_SECTIONS } from './terms-general';

export const TERMS_DOCUMENT: LegalDocumentData = {
  title: UI_TEXTS.TERMS_TITLE,
  updatedAt: '15 декабря 2026 г.',
  crossLinkPrompt: 'Порядок обработки сведений о пользователях описан в документе:',
  crossLinkLabel: UI_TEXTS.PRIVACY_TITLE,
  crossLinkTo: APP_ROUTES.PRIVACY,
  sections: [...TERMS_GENERAL_SECTIONS, ...TERMS_DELIVERY_SECTIONS],
};
