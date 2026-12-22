import { useOrderLink } from '@/features/order-draft';
import { PUBLIC_SCROLL_OFFSET_CLASS } from '@/shared/config';
import { LANDING_SECTION_ID } from '@/shared/routes';
import { LinkButton } from '@/shared/ui/button';
import { LANDING_TEXTS } from '../config/texts';

export function HeroSection() {
  const orderLink = useOrderLink();

  return (
    <section
      id={LANDING_SECTION_ID.TOP}
      className={`${PUBLIC_SCROLL_OFFSET_CLASS} flex flex-col items-center gap-6 text-center`}
    >
      <h1 className="max-w-220 text-heading-lg font-bold min-[390px]:text-display-sm lg:text-display">
        {LANDING_TEXTS.HERO_TITLE}
      </h1>
      <p className="max-w-2xl text-body text-fg-secondary lg:text-heading-sm">
        {LANDING_TEXTS.HERO_LEAD}
      </p>
      {/* In a column the buttons stretch to the full width by themselves. */}
      <div className="flex w-full flex-col gap-3 lg:w-auto lg:flex-row">
        <LinkButton to={orderLink.to} onClick={orderLink.startOrder}>
          {LANDING_TEXTS.ORDER}
        </LinkButton>
        <LinkButton variant="secondary" href={`#${LANDING_SECTION_ID.HOW_IT_WORKS}`}>
          {LANDING_TEXTS.HOW_IT_WORKS}
        </LinkButton>
      </div>
    </section>
  );
}
