import { useForm } from '@/shared/lib/forms';
import { formatPhone } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Input } from '@/shared/ui/input';
import { showToast } from '@/shared/ui/toast';
import { type ProfileResponse, type UpdateProfileInput, updateProfile } from '../api/profile-api';
import { PROFILE_TEXTS, PROFILE_TOAST_KEYS } from '../config/texts';
import { buildPersonalInfoSchema, PROFILE_FIELD } from '../model/profile-forms';

type PersonalInfoFormProps = {
  profile: ProfileResponse;
  onProfileUpdated: (next: ProfileResponse) => void;
};

function buildInitialValues(profile: ProfileResponse): Record<string, string> {
  return {
    [PROFILE_FIELD.FIRST_NAME]: profile.firstName,
    [PROFILE_FIELD.LAST_NAME]: profile.lastName,
    [PROFILE_FIELD.PHONE]: profile.phone === null ? '' : formatPhone(profile.phone),
  };
}

function buildUpdatePayload(
  initial: Record<string, string>,
  data: Record<string, string>,
): UpdateProfileInput {
  const payload: UpdateProfileInput = {};

  if (data[PROFILE_FIELD.FIRST_NAME] !== initial[PROFILE_FIELD.FIRST_NAME]) {
    payload.firstName = data[PROFILE_FIELD.FIRST_NAME];
  }
  if (data[PROFILE_FIELD.LAST_NAME] !== initial[PROFILE_FIELD.LAST_NAME]) {
    payload.lastName = data[PROFILE_FIELD.LAST_NAME];
  }
  const nextPhone = data[PROFILE_FIELD.PHONE] ?? '';
  if (nextPhone !== '' && nextPhone !== initial[PROFILE_FIELD.PHONE]) {
    payload.phone = nextPhone;
  }

  return payload;
}

export function PersonalInfoForm({ profile, onProfileUpdated }: PersonalInfoFormProps) {
  const initialValues = buildInitialValues(profile);
  const { formRef, values, field, formError, isSubmitting, handleSubmit } = useForm({
    initialValues,
    schema: buildPersonalInfoSchema(profile.phone !== null),
    onSubmit: async (data) => {
      const payload = buildUpdatePayload(initialValues, data);
      if (Object.keys(payload).length === 0) {
        return;
      }
      const updated = await updateProfile(payload);
      onProfileUpdated(updated);
      showToast({
        key: PROFILE_TOAST_KEYS.PERSONAL,
        variant: 'success',
        title: PROFILE_TEXTS.PERSONAL_SAVED_TITLE,
        text: PROFILE_TEXTS.PERSONAL_SAVED_TEXT,
      });
    },
  });

  const isDirty =
    values[PROFILE_FIELD.FIRST_NAME] !== initialValues[PROFILE_FIELD.FIRST_NAME] ||
    values[PROFILE_FIELD.LAST_NAME] !== initialValues[PROFILE_FIELD.LAST_NAME] ||
    values[PROFILE_FIELD.PHONE] !== initialValues[PROFILE_FIELD.PHONE];

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Input
          label={PROFILE_TEXTS.LABEL_FIRST_NAME}
          autoComplete="given-name"
          {...field(PROFILE_FIELD.FIRST_NAME)}
        />
        <Input
          label={PROFILE_TEXTS.LABEL_LAST_NAME}
          autoComplete="family-name"
          {...field(PROFILE_FIELD.LAST_NAME)}
        />
      </div>
      <Input
        label={PROFILE_TEXTS.LABEL_PHONE}
        type="tel"
        autoComplete="tel"
        placeholder={PROFILE_TEXTS.PHONE_EMPTY}
        hint={PROFILE_TEXTS.PHONE_HINT}
        {...field(PROFILE_FIELD.PHONE)}
      />
      {formError === null ? null : <InlineAlert variant="error">{formError}</InlineAlert>}
      <div className="flex flex-col gap-2 *:w-full lg:flex-row-reverse lg:justify-start lg:gap-3 lg:*:w-auto">
        <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
          {isSubmitting ? PROFILE_TEXTS.SAVING_CHANGES : PROFILE_TEXTS.SAVE_CHANGES}
        </Button>
      </div>
    </form>
  );
}
