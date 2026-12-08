import { ApiError, HTTP_STATUS } from '@/shared/api';
import { useForm } from '@/shared/lib/forms';
import { APP_ROUTES } from '@/shared/routes';
import { requestPasswordRecovery } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Input } from '@/shared/ui/input';
import { TextLink } from '@/shared/ui/text-link';
import { FORGOT_PASSWORD_FIELD, FORGOT_PASSWORD_INITIAL_VALUES } from '../config/forms';
import { FORGOT_PASSWORD_TEXTS } from '../config/texts';
import { forgotPasswordFormSchema, readForgotPasswordError } from '../model/forgot-password-form';

type ForgotPasswordFormProps = {
  onSuccess: (email: string) => void;
};

export function ForgotPasswordForm({ onSuccess }: ForgotPasswordFormProps) {
  const { formRef, field, formError, isSubmitting, handleSubmit } = useForm({
    initialValues: FORGOT_PASSWORD_INITIAL_VALUES,
    schema: forgotPasswordFormSchema,
    onSubmit: async ({ email }) => {
      try {
        await requestPasswordRecovery(email);
        onSuccess(email);
      } catch (error) {
        throw new ApiError(HTTP_STATUS.BAD_REQUEST, readForgotPasswordError(error));
      }
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-heading-md font-semibold text-balance">
          {FORGOT_PASSWORD_TEXTS.TITLE}
        </h1>
        <p className="text-body text-pretty text-fg-secondary">{FORGOT_PASSWORD_TEXTS.SUBTITLE}</p>
      </div>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label={FORGOT_PASSWORD_TEXTS.LABEL_EMAIL}
          type="email"
          autoComplete="email"
          placeholder={FORGOT_PASSWORD_TEXTS.PLACEHOLDER_EMAIL}
          {...field(FORGOT_PASSWORD_FIELD.EMAIL)}
        />
        {formError === null ? null : <InlineAlert variant="error">{formError}</InlineAlert>}
        <div className="pt-2">
          <Button type="submit" fullWidth loading={isSubmitting}>
            {isSubmitting ? FORGOT_PASSWORD_TEXTS.SUBMITTING : FORGOT_PASSWORD_TEXTS.SUBMIT}
          </Button>
        </div>
      </form>
      <div className="text-center">
        <TextLink to={APP_ROUTES.AUTH} variant="standalone">
          {FORGOT_PASSWORD_TEXTS.BACK_TO_LOGIN}
        </TextLink>
      </div>
    </div>
  );
}
