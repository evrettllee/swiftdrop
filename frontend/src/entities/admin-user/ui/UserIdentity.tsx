import type { ReactNode } from 'react';
import { getInitials } from '@/shared/lib/format';
import { Avatar } from '@/shared/ui/avatar';
import { TruncatedText } from '@/shared/ui/truncated-text';

type UserIdentityProps = {
  firstName: string;
  lastName: string;
  email: string;
  name?: ReactNode;
  renderEmail?: (node: ReactNode) => ReactNode;
};

export function UserIdentity({ firstName, lastName, email, name, renderEmail }: UserIdentityProps) {
  const fullName = `${firstName} ${lastName}`;
  const emailNode = <TruncatedText text={email} className="text-caption text-fg-secondary" />;

  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar initials={getInitials(firstName, lastName)} size="small" />
      <span className="flex min-w-0 flex-col">
        <TruncatedText text={fullName} className="text-small font-semibold text-fg">
          {name ?? fullName}
        </TruncatedText>
        {renderEmail ? renderEmail(emailNode) : emailNode}
      </span>
    </span>
  );
}
