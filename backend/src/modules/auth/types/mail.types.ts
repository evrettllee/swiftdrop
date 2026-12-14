import type { EmailVerificationPurpose } from '@/common/enums/email-verification-purpose.enum';
import type { ReauthOperation } from '@/common/enums/reauth-operation.enum';
import type { InvitableRole } from '../constants/mail.constants';

type MailRecipientFields = {
  to: string;
  firstName: string;
  appUrl?: string;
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
  purpose?: EmailVerificationPurpose;
};

export type ReauthMailInput = MailRecipientFields & {
  code: string;
  expiresAt: Date;
  operation: ReauthOperation;
};

export type EmailChangeSecurityAlertMailInput = MailRecipientFields;
