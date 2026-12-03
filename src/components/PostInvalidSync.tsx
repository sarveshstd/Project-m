'use client';

import { useEffect } from 'react';

/**
 * Syncs ARIA `aria-invalid` state with native `:user-invalid` after interaction (blur / submit),
 * and provides WeakMap fallback when `:user-invalid` selector support is absent.
 */
export function PostInvalidSync() {
  useEffect(() => {
    const dirtyState = new WeakMap<Element, { interacted: boolean; blurred: boolean }>();
    const supportsUserInvalid =
      typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('selector(:user-invalid)');

    const syncElement = (target: EventTarget | null) => {
      if (
        !(target instanceof HTMLInputElement) &&
        !(target instanceof HTMLSelectElement) &&
        !(target instanceof HTMLTextAreaElement)
      ) {
        return;
      }

      if (supportsUserInvalid) {
        const invalid = target.matches(':user-invalid');
        if (invalid) {
          target.setAttribute('aria-invalid', 'true');
        } else if (target.hasAttribute('aria-invalid')) {
          target.removeAttribute('aria-invalid');
        }
        return;
      }

      const valid = target.checkValidity();
      target.classList.toggle('user-invalid-fallback', !valid);
      if (!valid) {
        target.setAttribute('aria-invalid', 'true');
      } else {
        target.removeAttribute('aria-invalid');
      }
    };

    const onBlur = (e: Event) => {
      const el = e.target;
      if (el instanceof Element) {
        const st = dirtyState.get(el) ?? { interacted: false, blurred: false };
        st.blurred = true;
        dirtyState.set(el, st);
        if (supportsUserInvalid || st.interacted) {
          syncElement(el);
        }
      }
    };

    const onInput = (e: Event) => {
      const el = e.target;
      if (el instanceof Element) {
        const st = dirtyState.get(el) ?? { interacted: false, blurred: false };
        st.interacted = true;
        dirtyState.set(el, st);
        if (supportsUserInvalid) {
          if (el.hasAttribute('aria-invalid')) syncElement(el);
        } else if (st.blurred) {
          syncElement(el);
        }
      }
    };

    document.addEventListener('blur', onBlur, true);
    document.addEventListener('input', onInput, true);
    return () => {
      document.removeEventListener('blur', onBlur, true);
      document.removeEventListener('input', onInput, true);
    };
  }, []);

  return null;
}

