import { EnvelopeSimpleIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { Button, LinkButton } from '@/shared/ui/button';
import { FORGOT_PASSWORD_TEXTS } from '../config/texts';

type RecoverySentViewProps = {
  email: string;
  onReset: () => void;
};

export function RecoverySentView({ email, onReset }: RecoverySentViewProps) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <EnvelopeSimpleIcon
        size={ICON_SIZE.XLARGE}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className="text-accent"
      />
      <div className="flex flex-col gap-3">
        <h1 className="text-heading-md font-semibold text-balance">
          {FORGOT_PASSWORD_TEXTS.SENT_TITLE}
        </h1>
        <p className="text-body text-pretty text-fg-secondary">
          {FORGOT_PASSWORD_TEXTS.sentDescription(email)}
        </p>
      </div>
      <div className="flex w-full flex-col gap-2 pt-2">
        <LinkButton to={APP_ROUTES.AUTH} fullWidth>
          {FORGOT_PASSWORD_TEXTS.BACK_TO_LOGIN}
        </LinkButton>
        <Button type="button" variant="text" fullWidth onClick={onReset}>
          {FORGOT_PASSWORD_TEXTS.TRY_OTHER_EMAIL}
        </Button>
      </div>
    </div>
  );
}
