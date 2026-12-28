import { useEffect, useRef } from 'react';

interface StackEntry {
  id: string;
  onClose: () => void;
}

const modalStack: StackEntry[] = [];
let programmaticBackCount = 0;
let listenerAttached = false;
let idCounter = 0;

function handlePopState(): void {
  if (programmaticBackCount > 0) {
    programmaticBackCount -= 1;
    return;
  }
  const top = modalStack.pop();
  if (top) {
    top.onClose();
  }
}

function ensureListener(): void {
  if (listenerAttached || typeof window === 'undefined') return;
  window.addEventListener('popstate', handlePopState);
  listenerAttached = true;
}

/**
 * Registers an open modal/sheet on a LIFO history back stack.
 * Pressing hardware/browser Back closes only the topmost overlay.
 */
export function useModalBackHandler(open: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  const entryIdRef = useRef<string | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;

    ensureListener();
    const entryId = `tf-modal-${++idCounter}`;
    entryIdRef.current = entryId;

    modalStack.push({
      id: entryId,
      onClose: () => onCloseRef.current(),
    });
    window.history.pushState({ modalId: entryId }, '');

    return () => {
      const idx = modalStack.findIndex((item) => item.id === entryId);
      if (idx !== -1) {
        modalStack.splice(idx, 1);
        programmaticBackCount += 1;
        window.history.back();
      }
      entryIdRef.current = null;
    };
  }, [open]);
}
