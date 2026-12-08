import { type ReactNode, useEffect, useState } from 'react';
import {
  type ConfigurableNotificationCategory,
  type UserSettingsUpdateResult,
  useUserSettingsStore,
} from '@/entities/user-setting';
import { buildAccountSectionTabs } from '@/shared/routes';
import { useAuthStore, useOnSessionChange } from '@/shared/session';
import { NavTabs } from '@/shared/ui/nav-tabs';
import { PageTitle } from '@/shared/ui/page-title';
import { showToast } from '@/shared/ui/toast';
import { SETTINGS_PAGE_TEXTS, SETTINGS_TOAST_KEY } from '../config/texts';
import { AppearanceSection } from './AppearanceSection';
import { NotificationsSection } from './NotificationsSection';

export function SettingsPage(): ReactNode {
  const user = useAuthStore((state) => state.user);
  const status = useUserSettingsStore((state) => state.status);
  const settings = useUserSettingsStore((state) => state.settings);
  const errorMessage = useUserSettingsStore((state) => state.errorMessage);
  const saveErrorMessage = useUserSettingsStore((state) => state.saveErrorMessage);
  const pendingKeys = useUserSettingsStore((state) => state.pendingKeys);
  const [statusAnnouncement, setStatusAnnouncement] = useState('');

  useOnSessionChange(() => setStatusAnnouncement(''));
  useEffect(() => {
    if (user !== null) {
      void useUserSettingsStore.getState().ensureLoaded();
    }
  }, [user]);

  if (user === null) {
    return null;
  }

  async function handleUpdate(run: () => Promise<UserSettingsUpdateResult>): Promise<void> {
    setStatusAnnouncement('');
    const result = await run();
    if (result.ok) {
      setStatusAnnouncement(SETTINGS_PAGE_TEXTS.SAVED_STATUS);
    } else if (result.errorMessage !== null) {
      showToast({
        key: SETTINGS_TOAST_KEY,
        variant: 'error',
        title: SETTINGS_PAGE_TEXTS.NOTIFICATIONS_SAVE_ERROR,
        text: result.errorMessage,
      });
    }
  }

  const hasPending = Object.values(pendingKeys).some(Boolean);
  const announcement = hasPending ? SETTINGS_PAGE_TEXTS.SAVING_STATUS : statusAnnouncement;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageTitle>{SETTINGS_PAGE_TEXTS.PAGE_TITLE}</PageTitle>
      <NavTabs
        className="lg:hidden"
        label={SETTINGS_PAGE_TEXTS.TABS_LABEL}
        tabs={buildAccountSectionTabs(user.role, 'settings')}
      />
      <AppearanceSection />
      <NotificationsSection
        role={user.role}
        status={status}
        settings={settings}
        errorMessage={errorMessage}
        saveErrorMessage={saveErrorMessage}
        pendingKeys={pendingKeys}
        statusAnnouncement={announcement}
        onRetry={() => void useUserSettingsStore.getState().reload()}
        onToggleCategory={(category: ConfigurableNotificationCategory, nextValue: boolean) =>
          void handleUpdate(() =>
            useUserSettingsStore.getState().toggleCategory(category, nextValue),
          )
        }
        onToggleSound={(nextValue) =>
          void handleUpdate(() => useUserSettingsStore.getState().toggleSound(nextValue))
        }
      />
    </div>
  );
}
