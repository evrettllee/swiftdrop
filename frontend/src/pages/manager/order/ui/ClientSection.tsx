import { EnvelopeSimpleIcon, PhoneIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, formatPhone, getNameInitials } from '@/shared/lib/format';
import type { ManagerOrderDetails } from '@/shared/staff-api';
import { Avatar } from '@/shared/ui/avatar';
import { LinkButton } from '@/shared/ui/button';
import { Section } from '@/shared/ui/section';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { type QuickViewDetail, UserQuickView } from '@/shared/ui/user-quick-view';
import { MANAGER_ORDER_TEXTS as TEXTS } from '../config/texts';
import { Fact } from './Fact';

type ClientSectionProps = {
  orderId: number;
  client: ManagerOrderDetails['client'];
};

function buildClientDetails(client: ManagerOrderDetails['client']): QuickViewDetail[] {
  const details: QuickViewDetail[] = [];

  if (client.phone !== null) {
    details.push({
      id: 'phone',
      icon: PhoneIcon,
      label: TEXTS.PHONE,
      value: formatPhone(client.phone),
    });
  }

  if (client.email !== '') {
    details.push({
      id: 'email',
      icon: EnvelopeSimpleIcon,
      label: TEXTS.EMAIL,
      value: client.email,
    });
  }

  return details;
}

export function ClientSection({ orderId, client }: ClientSectionProps) {
  const telHref = client.phone === null ? null : buildTelHref(client.phone);
  const actions =
    telHref === null ? undefined : (
      <LinkButton
        variant="secondary"
        href={telHref}
        label={TEXTS.CALL_CLIENT}
        icon={<PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
      >
        {TEXTS.CALL}
      </LinkButton>
    );

  return (
    <Section title={TEXTS.SECTION_CLIENT}>
      <dl className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <Fact label={TEXTS.NAME} className="gap-2">
          <UserQuickView
            name={client.name}
            initials={getNameInitials(client.name)}
            roleLabel={TEXTS.ROLE_CLIENT}
            avatarUrl={client.avatarUrl}
            participantKey={`${orderId}:client:${client.id}`}
            details={buildClientDetails(client)}
            actions={actions}
            triggerClassName="-m-1 inline-flex max-w-full items-center gap-2.5 p-1"
          >
            <Avatar
              key={client.avatarUrl ?? 'initials'}
              size="small"
              initials={getNameInitials(client.name)}
              src={client.avatarUrl}
            />
            <TruncatedText text={client.name} className="min-w-0 text-fg" />
          </UserQuickView>
        </Fact>
        <Fact label={TEXTS.PHONE} className="gap-2" valueClassName="lg:leading-8">
          {client.phone === null ? TEXTS.NO_PHONE : formatPhone(client.phone)}
        </Fact>
        <Fact label={TEXTS.EMAIL} className="gap-2" valueClassName="lg:leading-8">
          {client.email}
        </Fact>
      </dl>
    </Section>
  );
}
