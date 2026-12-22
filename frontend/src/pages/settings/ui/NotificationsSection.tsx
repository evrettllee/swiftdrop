import { LockIcon, SpeakerHighIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import {
  type ConfigurableNotificationCategory,
  ROLE_CONFIGURABLE_CATEGORIES,
  SETTINGS_LOAD_STATUS,
  type SettingsLoadStatus,
  SOUND_PREFERENCE_KEY,
  type UserSettings,
} from '@/entities/user-setting';
import { UI_TEXTS } from '@/shared/config';
import type { Role } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { Divider } from '@/shared/ui/divider';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Panel } from '@/shared/ui/panel';
import { Skeleton } from '@/shared/ui/skeleton';
import { NOTIFICATION_CATEGORY_META, SETTINGS_PAGE_TEXTS } from '../config/texts';
import { NotificationPreferenceRow } from './NotificationPreferenceRow';

type NotificationsSectionProps = {
  role: Role;
  status: SettingsLoadStatus;
  settings: UserSettings | null;
  errorMessage: string | null;
  saveErrorMessage: string | null;
  pendingKeys: Readonly<Record<string, boolean>>;
  statusAnnouncement: string;
  onRetry: () => void;
  onToggleCategory: (category: ConfigurableNotificationCategory, nextValue: boolean) => void;
  onToggleSound: (nextValue: boolean) => void;
};

function NotificationsSkeleton(): ReactNode {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-12 w-full rounded-lg" />
      <Skeleton className="h-12 w-full rounded-lg" />
      <Skeleton className="h-12 w-full rounded-lg" />
    </div>
  );
}

type NotificationsRowsProps = {
  role: Role;
  settings: UserSettings;
  pendingKeys: Readonly<Record<string, boolean>>;
  onToggleCategory: (category: ConfigurableNotificationCategory, nextValue: boolean) => void;
  onToggleSound: (nextValue: boolean) => void;
};

function NotificationsRows({
  role,
  settings,
  pendingKeys,
  onToggleCategory,
  onToggleSound,
}: NotificationsRowsProps): ReactNode {
  return (
    <>
      {ROLE_CONFIGURABLE_CATEGORIES[role].map((category) => {
        const copy = NOTIFICATION_CATEGORY_META[category];
        return (
          <NotificationPreferenceRow
            key={category}
            title={copy.title}
            description={copy.description}
            checked={Reflect.get(settings.notifications, category) === true}
            disabled={pendingKeys[category] === true}
            icon={copy.icon}
            onChange={(nextValue) => onToggleCategory(category, nextValue)}
          />
        );
      })}
      <NotificationPreferenceRow
        title={SETTINGS_PAGE_TEXTS.SECURITY_TITLE}
        description={SETTINGS_PAGE_TEXTS.SECURITY_DESCRIPTION}
        checked
        disabled
        icon={LockIcon}
        onChange={() => undefined}
      />
      <Divider />
      <NotificationPreferenceRow
        title={SETTINGS_PAGE_TEXTS.SOUND_TITLE}
        description={SETTINGS_PAGE_TEXTS.SOUND_DESCRIPTION}
        checked={settings.soundEnabled}
        disabled={pendingKeys[SOUND_PREFERENCE_KEY] === true}
        icon={SpeakerHighIcon}
        onChange={onToggleSound}
      />
    </>
  );
}

export function NotificationsSection({
  role,
  status,
  settings,
  errorMessage,
  saveErrorMessage,
  pendingKeys,
  statusAnnouncement,
  onRetry,
  onToggleCategory,
  onToggleSound,
}: NotificationsSectionProps): ReactNode {
  const isInitialLoading =
    status === SETTINGS_LOAD_STATUS.LOADING ||
    (status === SETTINGS_LOAD_STATUS.IDLE && settings === null);

  return (
    <Panel title={SETTINGS_PAGE_TEXTS.NOTIFICATIONS_TITLE}>
      <span className="sr-only" aria-live="polite">
        {statusAnnouncement}
      </span>
      {isInitialLoading ? <NotificationsSkeleton /> : null}
      {status === SETTINGS_LOAD_STATUS.ERROR && settings === null ? (
        <InlineAlert variant="error" title={SETTINGS_PAGE_TEXTS.NOTIFICATIONS_LOAD_ERROR}>
          <div className="flex flex-col gap-3">
            {errorMessage === null ? null : <p>{errorMessage}</p>}
            <div>
              <Button variant="secondary" onClick={onRetry}>
                {UI_TEXTS.RETRY}
              </Button>
            </div>
          </div>
        </InlineAlert>
      ) : null}
      {settings === null ? null : (
        <NotificationsRows
          role={role}
          settings={settings}
          pendingKeys={pendingKeys}
          onToggleCategory={onToggleCategory}
          onToggleSound={onToggleSound}
        />
      )}
      {saveErrorMessage === null ? null : (
        <InlineAlert variant="error" title={SETTINGS_PAGE_TEXTS.NOTIFICATIONS_SAVE_ERROR}>
          <p>{saveErrorMessage}</p>
        </InlineAlert>
      )}
    </Panel>
  );
}
