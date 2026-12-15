import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { PUBLIC_CONTAINER_CLASS } from '@/shared/config';
import { CalculatorCard } from './calculator-card/CalculatorCard';
import { CtaSection } from './CtaSection';
import { FaqSection } from './FaqSection';
import { FeaturesSection } from './features-section/FeaturesSection';
import { HeroSection } from './HeroSection';
import { HowItWorks } from './HowItWorks';
import { TrackingSection } from './TrackingSection';

export function LandingPage() {
  const { hash, key } = useLocation();

  useEffect(() => {
    if (hash.length > 1) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [hash, key]);

  return (
    <>
      <div
        className={`${PUBLIC_CONTAINER_CLASS} flex w-full flex-col gap-12 py-12 lg:gap-24 lg:py-24`}
      >
        <HeroSection />
        <CalculatorCard />
      </div>
      <HowItWorks />
      <TrackingSection />
      <FeaturesSection />
      <FaqSection />
      <CtaSection />
    </>
  );
}
