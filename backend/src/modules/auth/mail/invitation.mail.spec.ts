import { ROLE } from '@/common/enums/role.enum';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import { buildInvitationMail } from './invitation.mail';

const LINK = 'https://swiftdrop.example/set-password/abc_DEF-123';
const EXPIRES_AT = new Date('2026-11-13T09:05:00.000Z');
const INPUT = {
  to: 'courier@example.com',
  firstName: 'Иван',
  roleName: ROLE.COURIER,
  link: LINK,
  expiresAt: EXPIRES_AT,
};

describe('buildInvitationMail', () => {
  it('should write the invitation text line by line when a courier is invited', () => {
    const mail = buildInvitationMail(INPUT);

    expect(mail).toMatchObject({
      kind: MAIL_KIND.INVITATION,
      to: INPUT.to,
      subject: 'Приглашение в SwiftDrop',
    });
    expect(mail.text).toBe(
      [
        'Здравствуйте, Иван!',
        'Вас пригласили в SwiftDrop как курьера. Создайте пароль по ссылке, она действует 72 часа:',
        LINK,
        'Если вы не ждали это письмо, просто проигнорируйте его.',
      ].join('\n\n'),
    );
  });

  it('should name the manager role when a manager is invited', () => {
    const mail = buildInvitationMail({ ...INPUT, roleName: ROLE.MANAGER });

    expect(mail.text).toContain('как менеджера.');
    expect(mail.html).toContain('как менеджера.');
  });

  it('should put the link on the button and under it when the html is built', () => {
    const { html } = buildInvitationMail(INPUT);

    expect(html).toContain(`<a href="${LINK}"`);
    expect(html).toContain('>Создать пароль</a>');
    expect(html.split(LINK)).toHaveLength(4);
    expect(html).toContain('она действует 72 часа:');
    expect(html).toContain('просто проигнорируйте его.');
    expect(html).not.toMatch(/<img|<link|<script|https?:\/\/(?!swiftdrop\.example)/i);

    const productionHtml = buildInvitationMail({
      ...INPUT,
      appUrl: 'https://swiftdrop.example',
    }).html;
    expect(productionHtml).toContain('https://swiftdrop.example/email/swiftdrop-logo-mark.png');
    expect(productionHtml).toContain('https://swiftdrop.example/email/illu-person-invite.gif');
    expect(productionHtml).not.toMatch(/<link|<script|https?:\/\/(?!swiftdrop\.example)/i);
  });

  it('should escape the name in the html when it holds markup', () => {
    const { html, text } = buildInvitationMail({ ...INPUT, firstName: '<b>Иван</b>' });

    expect(html).toContain('Здравствуйте, &lt;b&gt;Иван&lt;/b&gt;!');
    expect(html).not.toContain('<b>');
    expect(text).toContain('Здравствуйте, <b>Иван</b>!');
  });
});
