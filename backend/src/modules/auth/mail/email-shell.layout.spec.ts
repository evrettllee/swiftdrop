import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { EMAIL_ASSET_FILES } from '../constants/mail.constants';
import { buildEmailChangeSecurityAlertMail } from './email-change-security-alert.mail';
import { buildEmailVerificationMail } from './email-verification.mail';
import { buildInvitationMail } from './invitation.mail';
import { buildPasswordRecoveryMail } from './password-recovery.mail';
import { buildPasswordResetByAdminMail } from './password-reset-by-admin.mail';
import { buildReauthOtpMail } from './reauth-otp.mail';

const EXPIRES_AT = new Date('2026-12-31T21:30:00.000Z');
const SAMPLE_LINK = 'https://swiftdrop.example/set-password/sample-token-123';
const PUBLIC_APP_URL = 'https://swiftdrop.example';

describe('Unified transactional email layout', () => {
  const buildAll = (appUrl?: string) => [
    buildInvitationMail({
      to: 'courier@example.com',
      firstName: 'Иван',
      roleName: ROLE.COURIER,
      link: SAMPLE_LINK,
      appUrl,
    }),
    buildPasswordResetByAdminMail({
      to: 'manager@example.com',
      firstName: 'Елена',
      link: SAMPLE_LINK,
      expiresAt: EXPIRES_AT,
      appUrl,
    }),
    buildPasswordRecoveryMail({
      to: 'client@example.com',
      firstName: 'Мария',
      link: SAMPLE_LINK,
      expiresAt: EXPIRES_AT,
      appUrl,
    }),
    buildEmailVerificationMail({
      to: 'verify@example.com',
      firstName: 'Анна',
      code: '048291',
      expiresAt: EXPIRES_AT,
      purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
      appUrl,
    }),
    buildEmailVerificationMail({
      to: 'new@example.com',
      firstName: 'Анна',
      code: '009120',
      expiresAt: EXPIRES_AT,
      purpose: EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
      appUrl,
    }),
    buildReauthOtpMail({
      to: 'reauth@example.com',
      firstName: 'Дмитрий',
      code: '015790',
      expiresAt: EXPIRES_AT,
      operation: REAUTH_OPERATION.END_SESSIONS,
      appUrl,
    }),
    buildEmailChangeSecurityAlertMail({
      to: 'old@example.com',
      firstName: '<script>Ольга</script>',
      appUrl,
    }),
  ];

  it('should render approved branding, illustrations, dark mode CSS, and no badges or alert boxes across all seven kinds', () => {
    const expectedAssets = [
      EMAIL_ASSET_FILES.PERSON_INVITE,
      EMAIL_ASSET_FILES.KEY_ADMIN_RESET,
      EMAIL_ASSET_FILES.LOCK_RECOVERY,
      EMAIL_ASSET_FILES.MAIL_VERIFY,
      EMAIL_ASSET_FILES.MAIL_CHANGE,
      EMAIL_ASSET_FILES.SHIELD_REAUTH,
      EMAIL_ASSET_FILES.SHIELD_ALERT_STATIC,
    ];

    buildAll(PUBLIC_APP_URL).forEach((mail, index) => {
      expect(mail.html).toContain('https://swiftdrop.example/email/swiftdrop-logo-mark.png');
      expect(mail.html).toContain(`https://swiftdrop.example/email/${expectedAssets[index]}`);
      expect(mail.html).toContain('Swift</span><span class="brand-drop"');
      expect(mail.html).toContain('SwiftDrop: сервис доставки');
      expect(mail.html).toContain('prefers-color-scheme:dark');
      expect(mail.html).not.toMatch(/badge-accent|badge-warning|alert-box|brand-mark|>SD</);
      expect(mail.html).not.toMatch(/<svg|<link|<script|localhost|—/i);
      expect(mail.text).not.toContain('—');
    });
  });

  it('should omit localhost image URLs while preserving readable live wordmark branding', () => {
    for (const mail of buildAll('http://localhost:5173')) {
      expect(mail.html).toContain('Swift</span><span class="brand-drop"');
      expect(mail.html).not.toContain('<img');
      expect(mail.html).not.toContain('localhost:5173/email');
    }
  });

  it('should render contiguous selectable OTPs preserving leading zeros for email_change and identity_verification', () => {
    const emailChange = buildEmailVerificationMail({
      to: 'new@example.com',
      firstName: 'Анна',
      code: '009120',
      expiresAt: EXPIRES_AT,
      purpose: EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
      appUrl: PUBLIC_APP_URL,
    });
    const reauth = buildReauthOtpMail({
      to: 'reauth@example.com',
      firstName: 'Дмитрий',
      code: '015790',
      expiresAt: EXPIRES_AT,
      operation: REAUTH_OPERATION.CHANGE_EMAIL,
      appUrl: PUBLIC_APP_URL,
    });

    expect(emailChange.kind).toBe(MAIL_KIND.EMAIL_CHANGE);
    expect(emailChange.html).toContain('>009120</span>');
    expect(emailChange.html).toContain('user-select:all');
    expect(emailChange.text).toContain('009120');

    expect(reauth.kind).toBe(MAIL_KIND.IDENTITY_VERIFICATION);
    expect(reauth.html).toContain('>015790</span>');
    expect(reauth.html).toContain('смены email');
    expect(reauth.text).toContain('015790');
  });

  it('should keep security alert static and escape recipient names without boxes', () => {
    const alert = buildEmailChangeSecurityAlertMail({
      to: 'old@example.com',
      firstName: '<img src=x>Ольга',
      appUrl: PUBLIC_APP_URL,
    });

    expect(alert.kind).toBe(MAIL_KIND.SECURITY_ALERT);
    expect(alert.html).toContain('security-note');
    expect(alert.html).toContain('illu-shield-alert-static.png');
    expect(alert.html).not.toContain('illu-shield-alert.gif');
    expect(alert.html).not.toContain('alert-box');
    expect(alert.html).toContain('&lt;img src=x&gt;Ольга');
    expect(alert.text).toContain('обратитесь в поддержку SwiftDrop');
  });
});
