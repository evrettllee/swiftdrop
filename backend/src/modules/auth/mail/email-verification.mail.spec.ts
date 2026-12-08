import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { buildEmailVerificationMail } from './email-verification.mail';

const CODE = '048291';
const INPUT = {
  to: 'client@example.com',
  firstName: 'Иван',
  code: CODE,
  expiresAt: new Date('2026-12-31T21:30:00.000Z'),
};

describe('buildEmailVerificationMail', () => {
  it('should include SwiftDrop branding, 6-digit code, 10-minute expiry, and security warning', () => {
    const mail = buildEmailVerificationMail(INPUT);

    expect(mail).toMatchObject({
      kind: MAIL_KIND.EMAIL_VERIFICATION,
      to: INPUT.to,
      subject: 'Подтверждение email в SwiftDrop',
    });
    expect(mail.text).toContain('Здравствуйте, Иван!');
    expect(mail.text).toContain('SwiftDrop');
    expect(mail.text).toContain(CODE);
    expect(mail.text).toContain('10 минут');
    expect(mail.text).toContain('01.01.2027 00:30');
    expect(mail.text).toContain('Никому не сообщайте');
    expect(mail.text).toContain('проигнорируйте');
    expect(mail.text).not.toContain('http');
    expect(mail.text).not.toContain('—');
    expect(mail.html).toContain(CODE);
    expect(mail.html).not.toContain('—');
  });
});
