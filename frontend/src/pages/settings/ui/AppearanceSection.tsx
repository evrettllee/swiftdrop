import { MoonIcon, SunIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { THEME, useThemeStore } from '@/shared/lib/theme';
import { Panel } from '@/shared/ui/panel';
import { RadioCard } from '@/shared/ui/radio-card';
import { SETTINGS_PAGE_TEXTS } from '../config/texts';

const THEME_RADIO_GROUP_NAME = 'settings-theme';

export function AppearanceSection(): ReactNode {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);

  return (
    <Panel
      title={SETTINGS_PAGE_TEXTS.APPEARANCE_TITLE}
      description={SETTINGS_PAGE_TEXTS.APPEARANCE_DESCRIPTION}
    >
      <div
        role="radiogroup"
        aria-label={SETTINGS_PAGE_TEXTS.THEME_GROUP_LABEL}
        className="grid grid-cols-1 gap-3 lg:grid-cols-2"
      >
        <RadioCard
          name={THEME_RADIO_GROUP_NAME}
          value={THEME.LIGHT}
          icon={SunIcon}
          title={SETTINGS_PAGE_TEXTS.THEME_LIGHT}
          density="centered"
          checked={theme === THEME.LIGHT}
          onChange={() => setTheme(THEME.LIGHT)}
        />
        <RadioCard
          name={THEME_RADIO_GROUP_NAME}
          value={THEME.DARK}
          icon={MoonIcon}
          title={SETTINGS_PAGE_TEXTS.THEME_DARK}
          density="centered"
          checked={theme === THEME.DARK}
          onChange={() => setTheme(THEME.DARK)}
        />
      </div>
    </Panel>
  );
}
