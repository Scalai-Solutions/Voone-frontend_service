"use client";

import { useLayoutEffect, useRef } from "react";

import { handleModeChanged, withModeHeader, type PageMode } from "@/lib/sandbox-mode";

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
 * Ordering: the wrapper must be on `window.fetch` before any data fetching starts. In React's
 * commit phase every layout effect of the tree runs before any passive effect (`useEffect`), and
 * React Query starts its fetches from passive effects, so installing in `useLayoutEffect` is
 * early enough for them. Layout effects themselves run children first and siblings in order, so
 * the layout renders this component as a LEAF placed BEFORE the page tree, not as a wrapper
 * around it: its layout effect then also runs before any layout effect of the pages.
 *
 * Installed once: the effect has no dependencies and the mode is read through a ref at call
 * time, so a `router.refresh()` that re-renders the layout in the other mode updates the echoed
 * mode without re-wrapping. Under strict mode's mount/unmount/mount the cleanup restores the
 * previous fetch before the second install, and the marker stops a second instance from
 * wrapping an already wrapped fetch. The cleanup restores only if `window.fetch` is still ours,
 * so it never removes something installed after it.
 */
export function SandboxModeFetchGuard({ mode }: { mode: PageMode }) {
  const modeRef = useRef(mode);

  useLayoutEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useLayoutEffect(() => {
    const previous = window.fetch as MarkedFetch;

    if (previous[INSTALLED]) return;

    const wrapped: MarkedFetch = withModeHeader(previous.bind(window), () => modeRef.current, {
      origin: window.location.origin,
      onModeChanged: () =>
        handleModeChanged({ reload: () => window.location.reload(), storage: sessionStorageOrNull() }),
    });

    wrapped[INSTALLED] = true;
    window.fetch = wrapped;

    return () => {
      if (window.fetch === wrapped) window.fetch = previous;
    };
  }, []);

  return null;
}
