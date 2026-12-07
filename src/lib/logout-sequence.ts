/**
 * The order logging out happens in, kept pure (every effect is injected) so it runs under
 * node:test. No `next/*` or `next-auth/*` imports.
 *
 * 1. Clear the dev cookies (what the mock session reads when authentication is disabled).
 * 2. Leave test mode (`POST /api/staff/sandbox/exit` clears the `voone_sandbox` cookie). BEFORE
 *    signing out: the exit route needs the session. Best effort: a refusal (403 for a staff role,
 *    409 outside test mode), a network error or no answer within `timeoutMs` never blocks logout.
 *    The NextAuth route clears the cookie on sign-out too; this is the first line.
 * 3. Sign out (NextAuth, no redirect). A failure here propagates and nothing navigates: the
 *    session would still be there.
 * 4. Load the login page FULLY: the React Query cache in the root providers belongs to the old
 *    session and mode, and must not survive into the next one (router.push would keep it).
 */

export const LOGIN_PATH = "/login";

const DEFAULT_EXIT_TIMEOUT_MS = 2_000;

export interface LogoutDeps {
  clearDevCookies: () => void;
  exitSandbox: (signal: AbortSignal) => Promise<unknown>;
  signOut: () => Promise<unknown>;
  assign: (url: string) => void;
  timeoutMs?: number;
}

export const runLogout = async (deps: LogoutDeps): Promise<void> => {
  deps.clearDevCookies();

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      deps.exitSandbox(controller.signal),
      new Promise((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve(undefined);
        }, deps.timeoutMs ?? DEFAULT_EXIT_TIMEOUT_MS);
      }),
    ]);
  } catch {
    // Best effort: leaving test mode must never stand in the way of logging out.
  } finally {
    clearTimeout(timer);
  }

  await deps.signOut();

  deps.assign(LOGIN_PATH);
};
