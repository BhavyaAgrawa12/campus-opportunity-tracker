import { useCallback, useRef } from 'react';

const focusable = 'a[href], button:enabled, input:not([type="hidden"]):enabled, select:enabled, textarea:enabled, [tabindex="0"]';

export function useDialogFocus(initialSelector) {
  const release = useRef(null);

  return useCallback(dialog => {
    release.current?.();
    release.current = null;
    if (!dialog) return;

    const opener = document.activeElement;
    const controls = () => [...dialog.querySelectorAll(focusable)]
      .filter(element => element.getClientRects().length > 0 && element.tabIndex >= 0);
    const focusFirst = () => (dialog.querySelector(initialSelector || '[data-initial-focus]') || controls()[0] || dialog)
      .focus({ preventScroll: true });

    function keepFocus(event) {
      if (!dialog.contains(event.target)) focusFirst();
    }

    function wrapTab(event) {
      if (event.key !== 'Tab') return;
      const items = controls();
      const index = items.indexOf(document.activeElement);
      if (index === -1 || (event.shiftKey ? index === 0 : index === items.length - 1)) {
        event.preventDefault();
        (items[event.shiftKey ? items.length - 1 : 0] || dialog).focus();
      }
    }

    dialog.addEventListener('keydown', wrapTab);
    document.addEventListener('focusin', keepFocus);
    const frame = requestAnimationFrame(focusFirst);
    release.current = () => {
      cancelAnimationFrame(frame);
      dialog.removeEventListener('keydown', wrapTab);
      document.removeEventListener('focusin', keepFocus);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [initialSelector]);
}
