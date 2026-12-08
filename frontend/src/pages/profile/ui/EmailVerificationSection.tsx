import { useEmailVerification } from '../model/useEmailVerification';
import { EmailVerificationBanner } from './EmailVerificationBanner';
import { EmailVerificationDialog } from './EmailVerificationDialog';

type EmailVerificationSectionProps = {
  email: string;
};

export function EmailVerificationSection({ email }: EmailVerificationSectionProps) {
  const verification = useEmailVerification();

  return (
    <>
      <EmailVerificationBanner
        isResending={verification.isResending}
        cooldownSeconds={verification.cooldownSeconds}
        resendError={verification.isDialogOpen ? null : verification.resendError}
        onEnterCode={verification.openDialog}
        onResend={() => void verification.resendCode()}
      />
      <EmailVerificationDialog
        email={email}
        isOpen={verification.isDialogOpen}
        code={verification.code}
        isComplete={verification.isComplete}
        confirmFailure={verification.confirmFailure}
        isWrong={verification.isWrong}
        resendError={verification.resendError}
        isSubmitting={verification.isSubmitting}
        isResending={verification.isResending}
        cooldownSeconds={verification.cooldownSeconds}
        inputRef={verification.inputRef}
        onClose={verification.closeDialog}
        onChangeCode={verification.changeCode}
        onSubmit={() => void verification.submitCode()}
        onResend={() => void verification.resendCode()}
      />
    </>
  );
}
