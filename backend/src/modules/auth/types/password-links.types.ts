import type { TOKEN_KIND, TokenKind } from '@/common/enums/token-kind.enum';
import type { PasswordLinkRole } from '../constants/password-links.constants';

export type IssuePasswordLinkInput =
  | {
      userId: number;
      kind: typeof TOKEN_KIND.INVITE | typeof TOKEN_KIND.RESET;
      createdBy: number | null;
      targetEmail?: string;
    }
  | {
      userId: number;
      kind: typeof TOKEN_KIND.RECOVERY;
      createdBy: null;
      targetEmail: string;
    };

export type IssuedPasswordLink = {
  token: string;
  expiresAt: Date;
};

export type PasswordLinkInfo = {
  kind: TokenKind;
  firstName: string;
  email: string;
  role: PasswordLinkRole;
};
