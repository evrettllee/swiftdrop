import { useState } from 'react';
import {
  SUPPORT_ATTACHMENT_POLICY,
  SUPPORT_SEND_FAILURE,
  type SupportMessage,
  type SupportSendErrorDetails,
  type SupportSide,
  sendSupportMessage,
  supportSendErrorDetails,
} from '@/shared/support-api';
import { isValidAttachmentSubmission } from '@/shared/ui/chat';
import { SUPPORT_VALIDATION_TEXTS } from './support-attachment';
import { clearSupportDraft, supportDraftScopeKey } from './support-draft-store';
import { usePersistentSupportDraft } from './usePersistentSupportDraft';

type SendOptions = {
  side: SupportSide;
  ticketId: number;
  onSent: (message: SupportMessage) => void;
  onClosed: () => void;
};

type FailureRecord = { scopeKey: string; details: SupportSendErrorDetails } | null;

async function submitSupportReply(
  options: SendOptions,
  draft: ReturnType<typeof usePersistentSupportDraft>,
  scopeKey: string,
  setIsSending: (sending: boolean) => void,
  setFailureDetails: (failure: FailureRecord) => void,
): Promise<boolean> {
  setIsSending(true);
  setFailureDetails(null);

  try {
    const files = draft.drafts.map((item) => item.file);
    const message = await sendSupportMessage(
      options.side,
      options.ticketId,
      draft.text.trim(),
      files,
    );
    options.onSent(message);
    draft.clearAfterSend(scopeKey);
    return true;
  } catch (error) {
    const details = supportSendErrorDetails(error);
    setFailureDetails({ scopeKey, details });
    if (details.kind === SUPPORT_SEND_FAILURE.CLOSED) {
      clearSupportDraft(options.side, options.ticketId);
      options.onClosed();
    }
    return false;
  } finally {
    setIsSending(false);
  }
}

export function useSupportSend(options: SendOptions) {
  const scopeKey = supportDraftScopeKey(options.side, options.ticketId);
  const draft = usePersistentSupportDraft(
    scopeKey,
    SUPPORT_ATTACHMENT_POLICY,
    SUPPORT_VALIDATION_TEXTS,
  );
  const [isSending, setIsSending] = useState(false);
  const [failureDetails, setFailureDetails] = useState<FailureRecord>(null);
  const activeFailure = failureDetails?.scopeKey === scopeKey ? failureDetails.details : null;
  const canSubmit = isValidAttachmentSubmission(draft.text, draft.drafts.length);

  async function send(): Promise<boolean> {
    if (isSending || !canSubmit) {
      return false;
    }

    return submitSupportReply(options, draft, scopeKey, setIsSending, setFailureDetails);
  }

  return {
    text: draft.text,
    drafts: draft.drafts,
    attachError: draft.attachError,
    setText: (nextText: string) => {
      setFailureDetails(null);
      draft.setText(nextText);
    },
    selectFiles: async (files: readonly File[]) => {
      setFailureDetails(null);
      return draft.selectFiles(files);
    },
    removeAttachment: (id: string) => {
      setFailureDetails(null);
      draft.removeAttachment(id);
    },
    isSending,
    canSubmit,
    failure: activeFailure?.kind ?? null,
    errorMessage: activeFailure?.message ?? null,
    send: () => void send(),
    submitAsync: send,
  };
}

export type SupportSend = ReturnType<typeof useSupportSend>;
