/**
 * Reference-counted body scroll lock for overlapping BottomSheets & Modals.
 * Prevents document.body.style.overflow from getting stuck at 'hidden'
 * when stacked modals open/close out of order or parent components re-render.
 */
let activeLocks = 0;

export function lockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  activeLocks += 1;
  if (activeLocks === 1) {
    document.body.style.overflow = 'hidden';
  }
}

export function unlockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  activeLocks = Math.max(0, activeLocks - 1);
  if (activeLocks === 0) {
    document.body.style.overflow = '';
  }
}

export function isBodyScrollLocked(): boolean {
  return activeLocks > 0;
}
