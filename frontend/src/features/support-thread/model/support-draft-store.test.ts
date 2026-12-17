import { expect, test } from '@playwright/test';
import type { AttachmentDraft } from '@/shared/ui/chat';
import { createSupportDraftStore, MAX_SUPPORT_DRAFT_SCOPES } from './support-draft-store';

function makeDraft(id: string): AttachmentDraft {
  return {
    id,
    file: new File(['image'], `${id}.png`, { type: 'image/png' }),
    objectUrl: `blob:test/${id}`,
  };
}

test('should keep drafts isolated per ticket scope without cross-ticket contamination', () => {
  const revoked: string[] = [];
  const store = createSupportDraftStore(
    (items) => revoked.push(...items.map((item) => item.objectUrl)),
    (item) => {
      if (item !== null) revoked.push(item.objectUrl);
    },
  );

  store.setText('staff:1', 'Черновик тикета 1');
  store.appendDrafts('staff:1', [makeDraft('a1')]);
  store.setText('staff:2', 'Черновик тикета 2');

  expect(store.getSnapshot('staff:1').text).toBe('Черновик тикета 1');
  expect(store.getSnapshot('staff:1').drafts.map((d) => d.id)).toEqual(['a1']);
  expect(store.getSnapshot('staff:2').text).toBe('Черновик тикета 2');
  expect(store.getSnapshot('staff:2').drafts).toEqual([]);
  expect(revoked).toEqual([]);
});

test('should revoke object URLs when removing an attachment, clearing a scope, evicting LRU, or changing session epoch', () => {
  const revoked: string[] = [];
  const store = createSupportDraftStore(
    (items) => revoked.push(...items.map((item) => item.objectUrl)),
    (item) => {
      if (item !== null) revoked.push(item.objectUrl);
    },
  );

  store.appendDrafts('staff:10', [makeDraft('d1'), makeDraft('d2')]);
  store.removeDraft('staff:10', 'd1');
  expect(revoked).toEqual(['blob:test/d1']);
  expect(store.getSnapshot('staff:10').drafts.map((d) => d.id)).toEqual(['d2']);

  store.clear('staff:10');
  expect(revoked).toEqual(['blob:test/d1', 'blob:test/d2']);

  for (let idx = 1; idx <= MAX_SUPPORT_DRAFT_SCOPES + 1; idx += 1) {
    store.appendDrafts(`staff:${idx}`, [makeDraft(`e${idx}`)]);
  }
  expect(store.scopeCount()).toBe(MAX_SUPPORT_DRAFT_SCOPES);
  expect(revoked).toContain('blob:test/e1');

  store.syncSessionEpoch(1);
  expect(store.scopeCount()).toBe(0);
  expect(revoked).toContain('blob:test/e2');
});
