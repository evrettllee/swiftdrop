import { type Dispatch, type SetStateAction, useState } from 'react';
import { useSupportAttachmentDraft } from '@/features/support-thread';
import { createMyTicket, SUPPORT_TOPIC, type SupportTopic } from '@/shared/support-api';
import {
  clearDraftFieldErrors,
  type NewTicketDraft,
  type NewTicketErrors,
  newTicketFailureOutcome,
  toNewTicket,
  validateDraft,
} from '../lib/new-ticket';

type NewTicketOptions = {
  initialOrderId: number | null;
  onCreated: (ticketId: number) => void;
  onAlreadyOpen: (ticketId: number) => void;
};

const NEW_TICKET_SCOPE = 'new-ticket';

async function submitTicket(
  draft: NewTicketDraft,
  attachments: ReturnType<typeof useSupportAttachmentDraft>,
  callbacks: Pick<NewTicketOptions, 'onCreated' | 'onAlreadyOpen'>,
  setErrors: (errors: NewTicketErrors) => void,
  setFormError: (error: string | null) => void,
  setIsSending: (sending: boolean) => void,
): Promise<void> {
  setIsSending(true);
  try {
    const ticket = await createMyTicket(
      toNewTicket(
        draft,
        attachments.drafts.map((item) => item.file),
      ),
    );
    attachments.clearAfterSend(NEW_TICKET_SCOPE);
    callbacks.onCreated(ticket.id);
  } catch (error) {
    const outcome = newTicketFailureOutcome(error);
    if (outcome.openTicketId === null) {
      setErrors(outcome.errors);
      setFormError(outcome.formError);
    } else {
      attachments.clearAfterSend(NEW_TICKET_SCOPE);
      callbacks.onAlreadyOpen(outcome.openTicketId);
    }
  } finally {
    setIsSending(false);
  }
}

function createTicketSetters(
  change: (patch: Partial<NewTicketDraft>) => void,
  attachments: ReturnType<typeof useSupportAttachmentDraft>,
  setFormError: (message: string | null) => void,
  setErrors: Dispatch<SetStateAction<NewTicketErrors>>,
) {
  return {
    setTopic: (topic: SupportTopic) => change({ topic }),
    setSubject: (subject: string) => change({ subject }),
    setOrderId: (orderId: number | null) => change({ orderId }),
    setMessage: (message: string) => change({ message }),
    selectFiles: async (files: readonly File[]) => {
      setFormError(null);
      if (await attachments.selectFiles(files)) {
        setErrors((value) => clearDraftFieldErrors(value, { message: '' }));
      }
    },
    removeAttachment: (id: string) => {
      setFormError(null);
      attachments.removeAttachment(id);
    },
  };
}

export function useNewTicket({ initialOrderId, onCreated, onAlreadyOpen }: NewTicketOptions) {
  const [draft, setDraft] = useState<NewTicketDraft>({
    topic: SUPPORT_TOPIC.ORDER_PROBLEM,
    subject: '',
    orderId: initialOrderId,
    message: '',
  });
  const attachments = useSupportAttachmentDraft(NEW_TICKET_SCOPE);
  const [errors, setErrors] = useState<NewTicketErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const change = (patch: Partial<NewTicketDraft>) => {
    setDraft((value) => ({ ...value, ...patch }));
    setErrors((value) => clearDraftFieldErrors(value, patch));
    setFormError(null);
  };

  function submit(): void {
    const found = validateDraft(draft, attachments.drafts.length);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length === 0 && !isSending) {
      void submitTicket(
        draft,
        attachments,
        { onCreated, onAlreadyOpen },
        setErrors,
        setFormError,
        setIsSending,
      );
    }
  }

  return {
    draft,
    attachments,
    errors,
    formError,
    isSending,
    ...createTicketSetters(change, attachments, setFormError, setErrors),
    submit,
  };
}

export type NewTicketModel = ReturnType<typeof useNewTicket>;
