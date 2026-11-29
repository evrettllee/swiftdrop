import type { InvitableRole } from '../constants/mail.constants';

type MailRecipientFields = {
  to: string;
  firstName: string;
};

type MailLinkFields = MailRecipientFields & {
  link: string;
};

export type InvitationMailInput = MailLinkFields & {
  roleName: InvitableRole;
};

export type PasswordResetByAdminMailInput = MailLinkFields & {
  expiresAt: Date;
};

export type PasswordRecoveryMailInput = MailLinkFields & {
  expiresAt: Date;
};

export type EmailVerificationMailInput = MailRecipientFields & {
  code: string;
  expiresAt: Date;
};
