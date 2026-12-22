export { AUTH_STATUS } from './auth-status';
export {
  AUTH_SYNC_EVENT,
  markOAuthFlowStarted,
  publishAuthSyncEvent,
  subscribeAuthSync,
  type AuthSyncEvent,
  type AuthSyncEventType,
} from './auth-sync';
export type { AuthUser, Role } from './auth-user';
export { authResponseSchema, ROLE, ROLE_VALUES } from './auth-user';
export type { PasswordLink } from './password-link';
export { PASSWORD_LINK_KIND } from './password-link';
export {
  confirmEmailVerification,
  type EmailVerificationConfirmResult,
  fetchPasswordLink,
  requestPasswordRecovery,
  resendEmailVerification,
} from './session-api';
export {
  notifyRemoteSessionReplaced,
  notifySessionOwnerChangedForRealtime,
  type RealtimeSessionHandlers,
  registerRealtimeSessionHandlers,
} from './session-realtime-bridge';
export { EMAIL_VERIFICATION_RESEND_COOLDOWN_MS, useAuthStore } from './session-store';
export { useOnSessionChange } from './useOnSessionChange';
