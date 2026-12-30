"use client";

import { useEffect } from "react";

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export function PwaStandaloneAdminRedirect() {
  useEffect(() => {
    const isStandaloneDisplay =
      typeof window !== "undefined" &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as NavigatorWithStandalone).standalone === true);

    if (isStandaloneDisplay) {
      window.location.replace("/admin");
    }
  }, []);

  return null;
}
