"use client";

import { useEffect } from "react";

export function MobileZoomGuard() {
  useEffect(() => {
    let blurTimer: number | null = null;

    const preventGesture = (event: Event) => {
      event.preventDefault();
    };

    const handleFocusOut = (event: FocusEvent) => {
      if (!document.documentElement.classList.contains("rp-lock-viewport")) {
        return;
      }
      const target = event.target;
      if (
        !(target instanceof HTMLInputElement) &&
        !(target instanceof HTMLTextAreaElement) &&
        !(target instanceof HTMLSelectElement)
      ) {
        return;
      }
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      blurTimer = window.setTimeout(() => {
        if (!document.documentElement.classList.contains("rp-lock-viewport")) {
          return;
        }
        const active = document.activeElement;
        const stillEditing =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active instanceof HTMLSelectElement;
        if (!stillEditing) {
          window.scrollTo(0, 0);
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        }
      }, 150);
    };

    document.addEventListener("gesturestart", preventGesture, {
      passive: false,
    });
    document.addEventListener("gesturechange", preventGesture, {
      passive: false,
    });
    document.addEventListener("gestureend", preventGesture, {
      passive: false,
    });
    document.addEventListener("focusout", handleFocusOut);

    return () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
      document.removeEventListener("gestureend", preventGesture);
      document.removeEventListener("focusout", handleFocusOut);
    };
  }, []);

  return null;
}
