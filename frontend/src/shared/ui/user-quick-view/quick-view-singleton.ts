type CloseHandler = () => void;

let activeClose: CloseHandler | null = null;

export function claimQuickViewSlot(onClose: CloseHandler): void {
  if (activeClose !== null && activeClose !== onClose) {
    activeClose();
  }

  activeClose = onClose;
}

export function releaseQuickViewSlot(onClose: CloseHandler): void {
  if (activeClose === onClose) {
    activeClose = null;
  }
}
