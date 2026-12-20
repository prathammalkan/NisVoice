"use client";

import { useEffect, useState } from "react";
import { isNativeApp } from "./native/platform";

function isTextInputElement(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) {
    if (el.inputMode === "none") return false;
    return !["checkbox", "radio", "button", "submit", "reset", "file", "hidden", "color", "range"].includes(
      el.type
    );
  }
  return false;
}

/**
 * Dismisses the soft keyboard cleanly by blurring the active input and calling
 * Capacitor Keyboard.hide() when running inside a native shell.
 */
export async function hideMobileKeyboard(): Promise<void> {
  if (typeof document !== "undefined") {
    const active = document.activeElement;
    if (active instanceof HTMLElement) {
      active.blur();
    }
  }
  if (!isNativeApp()) return;
  try {
    const { Keyboard } = await import("@capacitor/keyboard");
    await Keyboard.hide();
  } catch {
    // Graceful no-op outside native shell
  }
}

/**
 * Tracks whether a software keyboard is currently open on native Android/iOS
 * or compact mobile browser viewports so fixed bars never trap Save buttons.
 */
export function useMobileKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    let lastWidth = window.innerWidth;
    let baselineHeight = window.innerHeight;

    if (isNativeApp()) {
      void import("@capacitor/keyboard")
        .then(async ({ Keyboard }) => {
          if (cancelled) return;
          const h1 = await Keyboard.addListener("keyboardWillShow", () => {
            if (!cancelled) setKeyboardOpen(true);
          });
          const h2 = await Keyboard.addListener("keyboardDidShow", () => {
            if (!cancelled) setKeyboardOpen(true);
          });
          const h3 = await Keyboard.addListener("keyboardWillHide", () => {
            if (!cancelled) setKeyboardOpen(false);
          });
          const h4 = await Keyboard.addListener("keyboardDidHide", () => {
            if (!cancelled) setKeyboardOpen(false);
          });
          if (cancelled) {
            void Promise.all([h1.remove(), h2.remove(), h3.remove(), h4.remove()]);
          } else {
            handles.push(h1, h2, h3, h4);
          }
        })
        .catch(() => {
          // Non-fatal fallback below
        });
    }

    const syncViewportState = () => {
      if (window.innerWidth !== lastWidth) {
        lastWidth = window.innerWidth;
        baselineHeight = window.innerHeight;
      } else if (window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight;
      }

      if (window.innerWidth > 640 || !isTextInputElement(document.activeElement)) {
        setKeyboardOpen(false);
        return;
      }

      const vv = window.visualViewport;
      const shrunkByVv = vv ? window.innerHeight - vv.height > 120 : false;
      const shrunkByResize = baselineHeight - window.innerHeight > 140;
      setKeyboardOpen(shrunkByVv || shrunkByResize);
    };

    const handleFocusChange = () => {
      if (!isTextInputElement(document.activeElement)) {
        setKeyboardOpen(false);
      } else {
        syncViewportState();
      }
    };

    const vv = window.visualViewport;
    vv?.addEventListener("resize", syncViewportState);
    window.addEventListener("resize", syncViewportState);
    document.addEventListener("focusin", handleFocusChange);
    document.addEventListener("focusout", handleFocusChange);

    return () => {
      cancelled = true;
      vv?.removeEventListener("resize", syncViewportState);
      window.removeEventListener("resize", syncViewportState);
      document.removeEventListener("focusin", handleFocusChange);
      document.removeEventListener("focusout", handleFocusChange);
      for (const handle of handles) {
        void handle.remove();
      }
    };
  }, []);

  return keyboardOpen;
}
