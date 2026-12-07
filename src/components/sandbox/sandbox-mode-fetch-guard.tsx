"use client";

import { useLayoutEffect, useState } from "react";

import {
  MODE_LOOP_EVENT,
  createModeLatch,
  handleModeChanged,
  shouldGoHome,
  withModeHeader,
  type PageMode,
} from "@/lib/sandbox-mode";

/** Marks the fetch this component installed, so a second instance never wraps it again. */
const INSTALLED = Symbol.for("voone.sandboxModeFetchGuard");

type MarkedFetch = typeof fetch & { [INSTALLED]?: true };

const sessionStorageOrNull = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/**
 * Echoes the mode this page was server-rendered in (`mode`, from `session.sandbox` in the
 * dashboard layout) as `x-voone-mode` on every same-origin /api/staff and /api/admin request, and
 * reloads the page when the server answers 409 SANDBOX_MODE_CHANGED (see sandbox-mode.ts, R11).
 *
 * The echoed mode is FROZEN AT MOUNT (`createModeLatch`): a later `router.refresh()` or other
 * server re-render of the layout into the other mode does not change it, because client state
 * from the old mode (React Query cache, open forms, a composed notification) survives such a
 * re-render and a write built from it must be refused. That re-render therefore costs one
 * refused request, then the notice and a full reload: intended, fail-closed. Entering and leaving
 * test mode must be done with a full page load (`window.location.assign(...)` to a dashboard URL),
 * never `router.refresh()` / `router.push`.
 *
 * Ordering: the wrapper must be on `window.fetch` before any data fetching starts. In React's
 * commit phase every layout effect of the tree runs before any passive effect (`useEffect`), and
 * React Query starts its fetches from passive effects, so installing in `useLayoutEffect` is
 * early enough for them. Layout effects themselves run children first and siblings in order, so
 * the layout renders this component as a LEAF placed BEFORE the page tree, not as a wrapper
 * around it: its layout effect then also runs before any layout effect of the pages.
 *
 * Installed once: the latched mode never changes, so the effect never re-runs after mount. Under
 * strict mode's mount/unmount/mount the cleanup restores the previous fetch before the second
 * install, and the marker stops a second instance from wrapping an already wrapped fetch. The
 * cleanup restores only if `window.fetch` is still ours, so it never removes something installed
 * after it.
 */
export function SandboxModeFetchGuard({ mode }: { mode: PageMode }) {
  const [latch] = useState(createModeLatch);
  // Idempotent: the first render latches the mount mode, later renders get the same value back.
  const echoed = latch(mode);

  useLayoutEffect(() => {
    const previous = window.fetch as MarkedFetch;

    if (previous[INSTALLED]) return;

    const wrapped: MarkedFetch = withModeHeader(previous.bind(window), echoed, {
      origin: window.location.origin,
      onModeChanged: () => {
        const result = handleModeChanged({
          // A URL holding an id from the other mode (/dashboard/templates/<id>) would land on an
          // error page after a reload in place, so such a page goes to the dashboard instead.
          // Both are full page loads.
          reload: () => {
            if (shouldGoHome(window.location.pathname)) {
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full page load, see above
              window.location.assign("/dashboard");
            } else {
              window.location.reload();
            }
          },
          storage: sessionStorageOrNull(),
        });

        // The loop error is in storage now, but storage events do not fire in this document: tell
        // the banner so it shows it without another load.
        if (result === "loop") window.dispatchEvent(new Event(MODE_LOOP_EVENT));
      },
    });

    wrapped[INSTALLED] = true;
    window.fetch = wrapped;

    return () => {
      if (window.fetch === wrapped) window.fetch = previous;
    };
  }, [echoed]);

  return null;
}
