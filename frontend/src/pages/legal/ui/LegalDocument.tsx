import { ArrowLeftIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ICON_SIZE, ICON_WEIGHT, PUBLIC_CONTAINER_CLASS, UI_TEXTS } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { ROLE, type Role, useAuthStore } from '@/shared/session';
import { LinkButton } from '@/shared/ui/button';
import { TextLink } from '@/shared/ui/text-link';
import { LEGAL_TEXTS } from '../config/texts';
import type { LegalDocumentData, LegalSection } from '../model/legal-document';
import { useActiveLegalSection } from '../model/useActiveLegalSection';
import { DesktopLegalContents, MobileLegalContents } from './LegalContents';

const SUPPORT_ROUTE_BY_ROLE: Partial<Record<Role, string>> = {
  [ROLE.CLIENT]: APP_ROUTES.SUPPORT,
  [ROLE.COURIER]: APP_ROUTES.COURIER_SUPPORT,
  [ROLE.MANAGER]: APP_ROUTES.MANAGER_SUPPORT,
};

function LegalContactNote() {
  const user = useAuthStore((state) => state.user);
  const supportRoute = user === null ? null : (SUPPORT_ROUTE_BY_ROLE[user.role] ?? null);

  if (supportRoute !== null) {
    return (
      <p>
        {LEGAL_TEXTS.SUPPORT_PREFIX_AUTH}{' '}
        <TextLink to={supportRoute}>{LEGAL_TEXTS.SUPPORT_LINK_LABEL}</TextLink>{' '}
        {LEGAL_TEXTS.SUPPORT_SUFFIX_AUTH}
      </p>
    );
  }

  if (user?.role === ROLE.ADMIN) {
    return <p>{LEGAL_TEXTS.SUPPORT_ADMIN_NOTE}</p>;
  }

  return (
    <p>
      {LEGAL_TEXTS.SUPPORT_PREFIX_GUEST}{' '}
      <TextLink to={APP_ROUTES.AUTH}>{LEGAL_TEXTS.SIGN_IN_LINK_LABEL}</TextLink>.
    </p>
  );
}

function LegalSectionBlock({ section }: { section: LegalSection }) {
  return (
    <section id={section.id} className="flex scroll-mt-18 flex-col gap-3 lg:scroll-mt-24">
      <h2 className="text-heading-sm font-semibold text-fg lg:text-heading-md">
        {section.heading}
      </h2>
      {section.paragraphs.map((paragraph) => (
        <p key={paragraph} className="text-body leading-relaxed text-fg">
          {paragraph}
        </p>
      ))}
      {section.bullets === undefined ? null : (
        <ul className="flex list-disc flex-col gap-2 ps-5 text-body leading-relaxed text-fg">
          {section.bullets.map((bullet) => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LegalHeader({ title, updatedAt }: { title: string; updatedAt: string }) {
  return (
    <header className="relative mb-8 flex flex-col gap-2 lg:mb-10">
      <div className="mb-4 min-[100rem]:absolute min-[100rem]:end-full min-[100rem]:top-0 min-[100rem]:me-8 min-[100rem]:mb-0">
        <LinkButton
          variant="text"
          to={APP_ROUTES.HOME}
          icon={<ArrowLeftIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
        >
          {UI_TEXTS.BACK_HOME}
        </LinkButton>
      </div>
      <h1 className="text-heading-md font-bold wrap-break-word text-fg lg:text-display-sm">
        {title}
      </h1>
      <p className="text-small text-fg-secondary">
        {`${LEGAL_TEXTS.LAST_UPDATED_PREFIX} ${updatedAt}`}
      </p>
    </header>
  );
}

export function LegalDocument({ document: doc }: { document: LegalDocumentData }) {
  const [isMobileContentsOpen, setIsMobileContentsOpen] = useState(false);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const { hash, key } = useLocation();
  const navigate = useNavigate();
  const { activeId, setManualActiveId } = useActiveLegalSection(
    doc.sections,
    bottomSentinelRef,
    hash,
    key,
  );

  useEffect(() => {
    if (hash.length <= 1) {
      return;
    }

    const target = window.document.getElementById(hash.slice(1));

    if (target === null) {
      return;
    }

    const rafId = requestAnimationFrame(() => {
      target.scrollIntoView();
    });

    return () => cancelAnimationFrame(rafId);
  }, [hash, key]);

  function handleSelectSection(sectionId: string): void {
    setIsMobileContentsOpen(false);
    setManualActiveId(sectionId);
    void navigate({ hash: `#${sectionId}` });
  }

  return (
    <div className={`${PUBLIC_CONTAINER_CLASS} py-8 lg:py-12`}>
      <LegalHeader title={doc.title} updatedAt={doc.updatedAt} />
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:items-start lg:gap-12">
        <MobileLegalContents
          sections={doc.sections}
          activeId={activeId}
          isOpen={isMobileContentsOpen}
          onToggle={() => setIsMobileContentsOpen((open) => !open)}
          onSelect={handleSelectSection}
        />
        <article className="min-w-0 lg:col-start-1 lg:row-start-1">
          <div className="flex flex-col gap-8 lg:gap-10">
            {doc.sections.map((section) => (
              <LegalSectionBlock key={section.id} section={section} />
            ))}
          </div>
          <div ref={bottomSentinelRef} aria-hidden="true" className="h-px w-full" />
          <footer className="mt-10 flex flex-col gap-3 border-t border-border pt-6 text-small text-fg-secondary">
            <p>
              {doc.crossLinkPrompt} <TextLink to={doc.crossLinkTo}>{doc.crossLinkLabel}</TextLink>.
            </p>
            <LegalContactNote />
          </footer>
        </article>
        <DesktopLegalContents
          sections={doc.sections}
          activeId={activeId}
          onSelect={handleSelectSection}
        />
      </div>
    </div>
  );
}
