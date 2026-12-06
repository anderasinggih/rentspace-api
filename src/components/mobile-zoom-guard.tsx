"use client";

import { useEffect } from "react";

export function MobileZoomGuard() {
  useEffect(() => {
    let blurTimer: number | null = null;

    const resetViewportScroll = () => {
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    const preventGesture = (event: Event) => {
      event.preventDefault();
    };

    const preventPinchTouch = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    };

    const handleFocusOut = (event: FocusEvent) => {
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
        const active = document.activeElement;
        const stillEditing =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active instanceof HTMLSelectElement;
        if (!stillEditing) {
          requestAnimationFrame(resetViewportScroll);
        }
      }, 120);
    };

    const handleVisualViewportChange = () => {
      const vv = window.visualViewport;
      if (!vv) {
        return;
      }
      const active = document.activeElement;
      const isEditing =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement;
      if (!isEditing && (vv.offsetTop > 0 || window.scrollY > 0)) {
        requestAnimationFrame(resetViewportScroll);
      }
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
    document.addEventListener("touchmove", preventPinchTouch, {
      passive: false,
    });
    document.addEventListener("focusout", handleFocusOut);
    window.visualViewport?.addEventListener(
      "resize",
      handleVisualViewportChange
    );
    window.visualViewport?.addEventListener(
      "scroll",
      handleVisualViewportChange
    );

    return () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
      document.removeEventListener("gestureend", preventGesture);
      document.removeEventListener("touchmove", preventPinchTouch);
      document.removeEventListener("focusout", handleFocusOut);
      window.visualViewport?.removeEventListener(
        "resize",
        handleVisualViewportChange
      );
      window.visualViewport?.removeEventListener(
        "scroll",
        handleVisualViewportChange
      );
    };
  }, []);

  return null;
}
