import { useEffect } from 'react';
import { PasswordField } from '@/features/password-fields';
import { useForm } from '@/shared/lib/forms';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Input } from '@/shared/ui/input';
import { SECURITY_TEXTS } from '../config/security';
import { buildChangeEmailSchema } from '../model/profile-forms';

type EmailChangeStartFormProps = {
  formId: string;
  currentEmail: string;
  hasPassword: boolean;
  onStart: (newEmail: string, currentPassword?: string) => Promise<void>;
  onSubmittingChange: (submitting: boolean) => void;
};

export function EmailChangeStartForm({
  formId,
  currentEmail,
  hasPassword,
  onStart,
  onSubmittingChange,
}: EmailChangeStartFormProps) {
  const { formRef, field, formError, isSubmitting, handleSubmit } = useForm({
    initialValues: { newEmail: '', currentPassword: '' },
    schema: buildChangeEmailSchema(currentEmail, hasPassword),
    onSubmit: async (data) => {
      await onStart(data.newEmail, hasPassword ? data.currentPassword : undefined);
    },
  });

  useEffect(() => {
    onSubmittingChange(isSubmitting);
  }, [isSubmitting, onSubmittingChange]);

  return (
    <form
      id={formId}
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-col gap-4"
    >
      <Input
        label={SECURITY_TEXTS.NEW_EMAIL_LABEL}
        type="email"
        autoComplete="email"
        {...field('newEmail')}
      />
      {hasPassword ? (
        <PasswordField
          label={SECURITY_TEXTS.CURRENT_PASSWORD_LABEL}
          autoComplete="current-password"
          {...field('currentPassword')}
        />
      ) : null}
      {formError === null ? null : <InlineAlert variant="error">{formError}</InlineAlert>}
    </form>
  );
}
