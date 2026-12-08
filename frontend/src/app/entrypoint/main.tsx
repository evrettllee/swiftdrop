import '@fontsource/inter/cyrillic-400.css';
import '@fontsource/inter/cyrillic-500.css';
import '@fontsource/inter/cyrillic-600.css';
import '@fontsource/inter/cyrillic-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { router } from '../routes/router';
import { bindCourierSessionCleanup } from './courier-session';
import { bindFeedCachesToSession } from './feed-cache-session';
import { bindNotificationsToSession } from './notification-session';
import { bindOrderDraftToSession } from './order-draft-session';
import { bindPostDeliveryPromptToSession } from './post-delivery-prompt-session';
import { bindSessionRotationCleanup } from './session-rotation-session';
import { bindToastToSession } from './toast-session';
import { bindUserSettingsToSession } from './user-settings-session';
import { useAuthStore } from '@/shared/session';
import { initTheme } from '@/shared/lib/theme';
import '../styles/index.css';

initTheme();
// Before the session check, so no change of the session is missed.
bindCourierSessionCleanup();
bindOrderDraftToSession();
bindFeedCachesToSession();
bindUserSettingsToSession();
bindNotificationsToSession();
bindToastToSession();
bindPostDeliveryPromptToSession();
bindSessionRotationCleanup();
void useAuthStore.getState().initialize();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
