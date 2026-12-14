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
  it('should put the URL on its own blank-line-separated paragraph without trailing punctuation', () => {
    const mail = buildPasswordRecoveryMail(INPUT);

    expect(mail).toMatchObject({
      kind: MAIL_KIND.PASSWORD_RECOVERY,
      to: INPUT.to,
      subject: 'Восстановление пароля SwiftDrop',
    });
    expect(mail.text).toBe(
      [
        'Здравствуйте, Мария!',
        'Вы запросили восстановление пароля для аккаунта SwiftDrop. Установите новый пароль по ссылке:',
        LINK,
        'Ссылка действует 30 минут (до 01.01.2027 00:30) и только один раз.',
        'Если вы не запрашивали восстановление пароля, просто проигнорируйте это письмо.',
      ].join('\n\n'),
    );
    expect(mail.text.split('\n')).toContain(LINK);
    expect(mail.text).not.toContain(`${LINK}.`);
    expect(mail.text).not.toContain('—');
    expect(mail.html).not.toContain('—');
  });

  it('should preserve the HTML button and fallback link and escape HTML', () => {
    const { html } = buildPasswordRecoveryMail(INPUT);
    const unsafe = buildPasswordRecoveryMail({
      ...INPUT,
      firstName: '<img src=x>',
      link: 'https://swiftdrop.example/set-password/"><script>',
    });

    expect(html).toContain(`<a href="${LINK}"`);
    expect(html).toContain('>Сбросить пароль</a>');
    expect(html.split(LINK)).toHaveLength(4);
    expect(unsafe.html).toContain('&lt;img src=x&gt;');
    expect(unsafe.html).toContain('set-password/&quot;&gt;&lt;script&gt;');
    expect(unsafe.html).not.toContain('<script>');
  });
});
