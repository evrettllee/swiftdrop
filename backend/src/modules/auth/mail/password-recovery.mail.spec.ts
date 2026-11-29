import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { buildPasswordRecoveryMail } from './password-recovery.mail';

const LINK = 'https://swiftdrop.example/set-password/recovery-token-123';
const INPUT = {
  to: 'client@example.com',
  firstName: 'Мария',
  link: LINK,
  expiresAt: new Date('2026-12-31T21:30:00.000Z'),
};

describe('buildPasswordRecoveryMail', () => {
  it('should include SwiftDrop branding, 30-minute expiry, ignore notice, and URL', () => {
    const mail = buildPasswordRecoveryMail(INPUT);

    expect(mail).toMatchObject({
      kind: MAIL_KIND.PASSWORD_RECOVERY,
      to: INPUT.to,
      subject: 'Восстановление пароля SwiftDrop',
    });
    expect(mail.text).toContain('Здравствуйте, Мария!');
    expect(mail.text).toContain('SwiftDrop');
    expect(mail.text).toContain('30 минут');
    expect(mail.text).toContain('01.01.2027 00:30');
    expect(mail.text).toContain(LINK);
    expect(mail.text).toContain('проигнорируйте');
    expect(mail.text).not.toContain('—');
    expect(mail.html).not.toContain('—');
  });

  it('should render a button and fallback link and escape HTML', () => {
    const { html } = buildPasswordRecoveryMail({
      ...INPUT,
      firstName: '<img src=x>',
      link: 'https://swiftdrop.example/set-password/"><script>',
    });

    expect(html).toContain('>Сбросить пароль</a>');
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).toContain('set-password/&quot;&gt;&lt;script&gt;');
    expect(html).not.toContain('<script>');
  });
});
