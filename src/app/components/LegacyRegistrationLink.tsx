"use client";

import { useEffect } from "react";

export default function LegacyRegistrationLink({ href }: { href: string }) {
  useEffect(() => {
    // Fragments from existing event links are only available in the browser.
    function openRegistration() {
      if (window.location.hash === "#registration") window.location.replace(href);
    }
    openRegistration();
    window.addEventListener("hashchange", openRegistration);
    return () => window.removeEventListener("hashchange", openRegistration);
  }, [href]);

  return null;
}
