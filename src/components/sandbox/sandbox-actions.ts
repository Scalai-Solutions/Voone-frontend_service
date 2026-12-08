import { sandboxErrorMessage } from "@/lib/sandbox-ui";

export type SandboxAction = "enter" | "exit" | "reset";

/**
 * Enters, leaves or resets test mode through this app's own handlers, and on success loads the
 * dashboard FULLY (`window.location.assign`). Never `router.refresh()` / `router.push`: client
 * state from the other mode (the React Query cache, open forms, a composed notification) must not
 * survive the change, and the page echoes the mode it was rendered in (see the fetch guard).
 *
 * Resolves with an error message (the backend's Spanish one when it sent one) and does nothing
 * else on failure; on success it never resolves usefully, the page is being replaced, so callers
 * keep their buttons disabled instead of re-enabling them.
 */
export async function runSandboxAction(action: SandboxAction): Promise<{ error: string } | null> {
  try {
    const response = await fetch(`/api/staff/sandbox/${action}`, { method: "POST" });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;

      return {
        error: sandboxErrorMessage(
          response.status,
          typeof body?.code === "string" ? body.code : undefined,
          typeof body?.message === "string" ? body.message : undefined,
        ),
      };
    }
  } catch {
    return { error: sandboxErrorMessage() };
  }

  // A full page load on purpose (router.push would keep the old mode's client state alive).
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/dashboard");

  return null;
}
