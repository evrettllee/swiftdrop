import { PRIVACY_DOCUMENT } from '../config/privacy';
import { LegalDocument } from './LegalDocument';

export function PrivacyPage() {
  return <LegalDocument document={PRIVACY_DOCUMENT} />;
}
