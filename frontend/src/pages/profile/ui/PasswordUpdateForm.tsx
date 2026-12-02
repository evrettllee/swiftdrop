import { useEffect } from 'react';
import { PasswordField, PasswordRequirements } from '@/features/password-fields';
import { useForm } from '@/shared/lib/forms';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { SECURITY_TEXTS } from '../config/security';
import { changePasswordFormSchema, initialPasswordFormSchema } from '../model/profile-forms';

type ChangeFormProps = {
  formId: string;
  onSubmit: (currentPassword: string, newPassword: string) => Promise<void>;
  onSubmittingChange: (submitting: boolean) => void;
};

type InitialFormProps = {
  formId: string;
  onSubmit: (newPassword: string) => Promise<void>;
  onSubmittingChange: (submitting: boolean) => void;
};

export function ChangePasswordForm({ formId, onSubmit, onSubmittingChange }: ChangeFormProps) {
  const { formRef, values, field, formError, isSubmitting, handleSubmit } = useForm({
    initialValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
    schema: changePasswordFormSchema,
    onSubmit: async (data) => onSubmit(data.currentPassword, data.newPassword),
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
      <PasswordField
        label={SECURITY_TEXTS.CURRENT_PASSWORD_LABEL}
        autoComplete="current-password"
        {...field('currentPassword')}
      />
      <div className="flex flex-col gap-2">
        <PasswordField
          label={SECURITY_TEXTS.NEW_PASSWORD_LABEL}
          autoComplete="new-password"
          {...field('newPassword')}
        />
        <PasswordRequirements value={values.newPassword ?? ''} />
      </div>
      <PasswordField
        label={SECURITY_TEXTS.CONFIRM_PASSWORD_LABEL}
        autoComplete="new-password"
        {...field('confirmPassword')}
      />
      {formError === null ? null : <InlineAlert variant="error">{formError}</InlineAlert>}
    </form>
  );
}

export function InitialPasswordForm({ formId, onSubmit, onSubmittingChange }: InitialFormProps) {
  const { formRef, values, field, formError, isSubmitting, handleSubmit } = useForm({
    initialValues: { newPassword: '', confirmPassword: '' },
    schema: initialPasswordFormSchema,
    onSubmit: async (data) => onSubmit(data.newPassword),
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
      <div className="flex flex-col gap-2">
        <PasswordField
          label={SECURITY_TEXTS.NEW_PASSWORD_LABEL}
          autoComplete="new-password"
          {...field('newPassword')}
        />
        <PasswordRequirements value={values.newPassword ?? ''} />
      </div>
      <PasswordField
        label={SECURITY_TEXTS.CONFIRM_PASSWORD_LABEL}
        autoComplete="new-password"
        {...field('confirmPassword')}
      />
      {formError === null ? null : <InlineAlert variant="error">{formError}</InlineAlert>}
    </form>
  );
}
