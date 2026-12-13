const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const TAB_KEY = 'Tab';

export type FocusableCandidate<TElement = HTMLElement> = {
  element: TElement;
  inputType?: string;
  radioName?: string;
  checked?: boolean;
};

function isRadioElement(element: HTMLElement): element is HTMLInputElement {
  return element instanceof HTMLInputElement && element.type === 'radio' && element.name !== '';
}

function isElementVisible(element: HTMLElement): boolean {
  if (element.hasAttribute('hidden') || element.closest('[hidden], [inert]') !== null) {
    return false;
  }

  const style = getComputedStyle(element);

  if (style.display === 'none' || style.visibility === 'hidden') {
    return false;
  }

  return element.getClientRects().length > 0;
}

export function filterTabbableCandidates<TElement>(
  candidates: readonly FocusableCandidate<TElement>[],
): FocusableCandidate<TElement>[] {
  const checkedByGroup = new Map<string, FocusableCandidate<TElement>>();

  for (const candidate of candidates) {
    if (candidate.inputType === 'radio' && candidate.radioName && candidate.checked) {
      checkedByGroup.set(candidate.radioName, candidate);
    }
  }

  return candidates.filter((candidate) => {
    if (candidate.inputType !== 'radio' || !candidate.radioName) {
      return true;
    }

    const checked = checkedByGroup.get(candidate.radioName);

    return checked === undefined || checked === candidate;
  });
}

function getTabbableElements(dialog: HTMLDialogElement): HTMLElement[] {
  const nodes = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    isElementVisible,
  );
  const candidates: FocusableCandidate[] = nodes.map((element) =>
    isRadioElement(element)
      ? {
          element,
          inputType: element.type,
          radioName: element.name,
          checked: element.checked,
        }
      : { element },
  );

  return filterTabbableCandidates(candidates).map((item) => item.element);
}

export function handleDialogTabKey(event: KeyboardEvent, dialog: HTMLDialogElement): void {
  if (event.key !== TAB_KEY || !dialog.open) {
    return;
  }

  const openModals = Array.from(document.querySelectorAll('dialog[open]'));

  if (openModals[openModals.length - 1] !== dialog) {
    return;
  }

  const tabbable = getTabbableElements(dialog);

  if (tabbable.length === 0) {
    event.preventDefault();
    dialog.focus();
    return;
  }

  const first = tabbable[0];
  const last = tabbable[tabbable.length - 1];
  const active = document.activeElement;
  const activeInside = active instanceof HTMLElement && dialog.contains(active);

  if (event.shiftKey) {
    if (!activeInside || active === dialog || active === first) {
      event.preventDefault();
      last.focus();
    }

    return;
  }

  if (!activeInside || active === last) {
    event.preventDefault();
    first.focus();
  }
}
