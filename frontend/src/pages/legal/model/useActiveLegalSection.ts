import { type RefObject, useEffect, useState } from 'react';
import type { LegalSection } from '../model/legal-document';

const SECTION_ROOT_MARGIN = '-88px 0px -35% 0px';
const SECTION_THRESHOLDS = [0, 0.25, 0.5, 1];

function resolveSectionIdFromHash(sections: readonly LegalSection[], hash: string): string | null {
  if (hash.length <= 1) {
    return null;
  }

  const targetId = hash.slice(1);

  return sections.some((section) => section.id === targetId) ? targetId : null;
}

function pickActiveSection(
  sections: readonly LegalSection[],
  visibleIds: ReadonlySet<string>,
  isBottomReached: boolean,
): string | null {
  if (isBottomReached && sections.length > 0) {
    return sections[sections.length - 1].id;
  }

  return sections.find((section) => visibleIds.has(section.id))?.id ?? null;
}

function observeLegalSections(
  sections: readonly LegalSection[],
  bottomSentinel: HTMLDivElement | null,
  onSectionChange: (id: string) => void,
): () => void {
  const visibleIds = new Set<string>();
  let isBottomReached = false;

  const updateActive = () => {
    const nextId = pickActiveSection(sections, visibleIds, isBottomReached);

    if (nextId !== null) {
      onSectionChange(nextId);
    }
  };

  const sectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          visibleIds.add(entry.target.id);
        } else {
          visibleIds.delete(entry.target.id);
        }
      }

      updateActive();
    },
    { rootMargin: SECTION_ROOT_MARGIN, threshold: SECTION_THRESHOLDS },
  );

  for (const section of sections) {
    const element = document.getElementById(section.id);

    if (element !== null) {
      sectionObserver.observe(element);
    }
  }

  const bottomObserver = new IntersectionObserver(
    (entries) => {
      isBottomReached = entries.some((entry) => entry.isIntersecting);
      updateActive();
    },
    { threshold: 0 },
  );

  if (bottomSentinel !== null) {
    bottomObserver.observe(bottomSentinel);
  }

  return () => {
    sectionObserver.disconnect();
    bottomObserver.disconnect();
  };
}

export function useActiveLegalSection(
  sections: readonly LegalSection[],
  bottomSentinelRef: RefObject<HTMLDivElement | null>,
  hash: string,
  locationKey: string,
): { activeId: string; setManualActiveId: (id: string) => void } {
  const [activeId, setActiveId] = useState<string>(
    () => resolveSectionIdFromHash(sections, hash) ?? sections[0]?.id ?? '',
  );

  useEffect(() => {
    const hashId = resolveSectionIdFromHash(sections, hash);
    const rafId = requestAnimationFrame(() => {
      if (hashId !== null) {
        setActiveId(hashId);
        return;
      }

      if (sections.length > 0) {
        setActiveId(sections[0].id);
      }
    });

    return () => cancelAnimationFrame(rafId);
  }, [sections, hash, locationKey]);

  useEffect(
    () =>
      observeLegalSections(sections, bottomSentinelRef.current, (nextId) => {
        setActiveId((current) => (current === nextId ? current : nextId));
      }),
    [sections, bottomSentinelRef],
  );

  return { activeId, setManualActiveId: setActiveId };
}
