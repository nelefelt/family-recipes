"use client";

// Wakes the API and its database as soon as a page opens, so they start while the user signs in.
// Both sleep when the app is idle, and waking them can take up to a minute. See docs/deploy.md.

import { useEffect } from "react";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";

export const ApiWarmUp = () => {
  useEffect(() => {
    // Only the wake-up matters, not the answer. A failure here changes nothing for the user.
    fetch(`${apiBaseUrl}/health/ready`).catch(() => {});
  }, []);

  return null;
};
