import { CaretDownIcon } from '@phosphor-icons/react';
import { type MouseEvent, useEffect, useId, useRef } from 'react';
import { ICON_SIZE, ICON_WEIGHT, ID_PART } from '@/shared/config';
import { LEGAL_TEXTS } from '../config/texts';
import type { LegalSection } from '../model/legal-document';

type LegalTocListProps = {
  sections: readonly LegalSection[];
  activeId: string;
  onSelect: (id: string) => void;
};

function LegalTocList({ sections, activeId, onSelect }: LegalTocListProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>, sectionId: string): void {
    event.preventDefault();
    onSelect(sectionId);
  }

  return (
    <ul className="flex flex-col border-s border-border">
      {sections.map((section) => {
        const isActive = section.id === activeId;

        return (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={isActive ? 'location' : undefined}
              onClick={(event) => handleClick(event, section.id)}
              className={`-ms-px block border-s-2 py-1.5 ps-3 text-small leading-snug transition-colors duration-150 motion-reduce:transition-none ${
                isActive
                  ? 'border-accent font-medium text-accent'
                  : 'border-transparent text-fg-secondary hover:border-handle hover:text-fg'
              }`}
            >
              {section.heading}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

type DesktopLegalContentsProps = {
  sections: readonly LegalSection[];
  activeId: string;
  onSelect: (id: string) => void;
};

export function DesktopLegalContents({ sections, activeId, onSelect }: DesktopLegalContentsProps) {
  const asideRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const aside = asideRef.current;

    if (aside === null || aside.scrollHeight <= aside.clientHeight) {
      return;
    }

    const activeLink = aside.querySelector<HTMLElement>('[aria-current="location"]');

    if (activeLink === null) {
      return;
    }

    const linkTop = activeLink.offsetTop;
    const linkBottom = linkTop + activeLink.offsetHeight;

    if (linkTop < aside.scrollTop) {
      aside.scrollTop = linkTop;
    } else if (linkBottom > aside.scrollTop + aside.clientHeight) {
      aside.scrollTop = linkBottom - aside.clientHeight;
    }
  }, [activeId]);

  return (
    <aside
      ref={asideRef}
      className="hidden lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:block lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto"
    >
      <p className="mb-3 text-small font-semibold text-fg">{LEGAL_TEXTS.TOC_TITLE}</p>
      <nav aria-label={LEGAL_TEXTS.TOC_TITLE}>
        <LegalTocList sections={sections} activeId={activeId} onSelect={onSelect} />
      </nav>
    </aside>
  );
}

type MobileLegalContentsProps = {
  sections: readonly LegalSection[];
  activeId: string;
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (id: string) => void;
};

export function MobileLegalContents({
  sections,
  activeId,
  isOpen,
  onToggle,
  onSelect,
}: MobileLegalContentsProps) {
  const id = useId();
  const buttonId = `${id}-${ID_PART.BUTTON}`;
  const panelId = `${id}-${ID_PART.PANEL}`;

  return (
    <div className="border-y border-border lg:hidden">
      <button
        type="button"
        id={buttonId}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 py-3 text-start text-small font-semibold text-fg"
      >
        <span>{LEGAL_TEXTS.TOC_TITLE}</span>
        <CaretDownIcon
          size={ICON_SIZE.SMALL}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className={`shrink-0 text-fg-secondary transition-transform duration-150 ease-out motion-reduce:transition-none ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      <nav id={panelId} aria-label={LEGAL_TEXTS.TOC_TITLE} hidden={!isOpen} className="pb-4">
        <LegalTocList sections={sections} activeId={activeId} onSelect={onSelect} />
      </nav>
    </div>
  );
}
