import { TERMS_DOCUMENT } from '../config/terms';
import { LegalDocument } from './LegalDocument';

export function TermsPage() {
  return <LegalDocument document={TERMS_DOCUMENT} />;
}
