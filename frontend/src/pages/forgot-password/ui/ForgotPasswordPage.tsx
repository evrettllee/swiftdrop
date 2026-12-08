import { useState } from 'react';
import { AuthFrame } from '@/shared/ui/auth-frame';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { RecoverySentView } from './RecoverySentView';

export function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  return (
    <AuthFrame>
      {submittedEmail === null ? (
        <ForgotPasswordForm onSuccess={setSubmittedEmail} />
      ) : (
        <RecoverySentView email={submittedEmail} onReset={() => setSubmittedEmail(null)} />
      )}
    </AuthFrame>
  );
}
