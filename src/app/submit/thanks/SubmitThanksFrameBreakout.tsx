"use client";

import { useEffect } from "react";

/** If Airtable redirected this page inside the form iframe, load it as the top window. */
export function SubmitThanksFrameBreakout() {
  useEffect(() => {
    try {
      if (window.self !== window.top && window.top) {
        window.top.location.href = window.location.href;
      }
    } catch {
      // Cross-origin parent: leave the iframe as-is.
    }
  }, []);

  return null;
}
