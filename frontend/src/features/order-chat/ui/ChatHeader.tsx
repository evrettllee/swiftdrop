import type { ReactNode } from 'react';
import { Avatar } from '@/shared/ui/avatar';
import { TruncatedText } from '@/shared/ui/truncated-text';

export type ChatPerson = {
  initials: string;
  name: string;
  details: string;
  avatarUrl?: string | null;
};

type ChatHeaderProps = {
  person: ChatPerson;
  renderPerson?: (content: ReactNode) => ReactNode;
  start?: ReactNode;
  end?: ReactNode;
  titleLevel: 'h1' | 'h2';
};

export function ChatHeader({
  person,
  renderPerson,
  start,
  end,
  titleLevel: Title,
}: ChatHeaderProps) {
  const avatar = (
    <Avatar
      key={person.avatarUrl ?? 'initials'}
      initials={person.initials}
      src={person.avatarUrl ?? null}
    />
  );

  return (
    <div className="flex min-h-16 shrink-0 items-center gap-3 border-b border-border bg-surface py-2 ps-1 pe-3 lg:bg-transparent lg:py-3 lg:ps-6">
      {start}
      {renderPerson ? (
        <div className="flex min-w-0 flex-1 items-center">
          {renderPerson(
            <span className="flex min-w-0 items-center gap-3">
              {avatar}
              <span className="flex min-w-0 flex-1 flex-col">
                <TruncatedText text={person.name} className="text-body font-semibold text-fg" />
                <TruncatedText
                  text={person.details}
                  className="text-small text-fg-secondary tabular-nums"
                />
              </span>
            </span>,
          )}
          <Title tabIndex={-1} className="sr-only outline-none">
            {person.name}
          </Title>
        </div>
      ) : (
        <>
          {avatar}
          <div className="flex min-w-0 flex-1 flex-col">
            <Title tabIndex={-1} className="min-w-0 text-body font-semibold outline-none">
              <TruncatedText text={person.name} className="block" />
            </Title>
            <TruncatedText
              text={person.details}
              className="text-small text-fg-secondary tabular-nums"
            />
          </div>
        </>
      )}
      {end}
    </div>
  );
}
