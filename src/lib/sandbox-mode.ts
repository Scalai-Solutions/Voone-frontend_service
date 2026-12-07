/**
 * The stale-tab guard of test mode ("Modo prueba"), ruling R11.
 *
 * The `voone_sandbox` cookie lapses after 8 h and Salir in another tab clears it, yet a page
 * rendered as "Modo prueba" keeps running. Its next request would resolve to the REAL session,
 * send a consistent real clinic id, and the backend would accept the write while the page still
 * says "prueba" (or the reverse, after entering test mode in another tab). So the browser echoes
 * the mode the page was SERVER-RENDERED in as `x-voone-mode: sandbox | real` on every
 * same-origin `/api/staff/*` and `/api/admin/*` request, and the shared guards in staff-guard.ts
 * refuse a present header that differs from the session's mode (409 SANDBOX_MODE_CHANGED). On
 * that answer the page stores a one-time notice and reloads, so it is rendered again in the
 * mode the session is really in.
 *
 * Pure: no `next/*` imports and no globals touched (origin, storage and reload are passed in),
 * so it runs under `node --test`.
 */

export type PageMode = "sandbox" | "real";

export const MODE_HEADER = "x-voone-mode";

/** sessionStorage key of the notice shown once after the reload (the banner reads it). */
export const MODE_NOTICE_KEY = "voone:sandbox-mode-notice";
export const MODE_NOTICE = "El modo prueba ha cambiado; hemos recargado la página.";

export const MODE_CHANGED_CODE = "SANDBOX_MODE_CHANGED";

type ModeSession = { sandbox?: boolean };

export const sessionMode = (session: ModeSession): PageMode => (session.sandbox === true ? "sandbox" : "real");

/**
 * Compares the page's echoed mode with the session's.
 *
 * - absent header (null/undefined): allowed; older clients and server-to-server calls send none;
 * - `sandbox` / `real` (exact, lower case): "mismatch" when it is not the session's mode;
 * - anything else, the empty string included: "invalid", never guessed at;
 * - no session: only a malformed header is refused here; the guard's own 403 handles the rest.
 */
export const modeMismatch = (
  header: string | null | undefined,
  session: ModeSession | null,
): null | "mismatch" | "invalid" => {
  if (header === null || header === undefined) return null;
  if (header !== "sandbox" && header !== "real") return "invalid";
  if (!session) return null;

  return header === sessionMode(session) ? null : "mismatch";
};

/** The guard's answer for a header/session pair: a Response to return instead, or null. */
export const modeRefusal = (header: string | null | undefined, session: ModeSession | null): Response | null => {
  const result = modeMismatch(header, session);

  if (result === "mismatch") {
    return Response.json(
      { code: MODE_CHANGED_CODE, message: "Ha cambiado el modo prueba. Recarga la página." },
      { status: 409 },
    );
  }

  if (result === "invalid") {
    return Response.json({ code: "INVALID_MODE", message: "Modo no válido." }, { status: 400 });
  }

  return null;
};

const GUARDED_PREFIXES = ["/api/staff", "/api/admin"];

/** Whether a URL (relative or absolute) is a same-origin `/api/staff` or `/api/admin` request. */
export const isGuardedUrl = (url: string, origin: string): boolean => {
  let parsed: URL;

  try {
    parsed = new URL(url, origin);
  } catch {
    return false;
  }

  if (parsed.origin !== new URL(origin).origin) return false;

  return GUARDED_PREFIXES.some(
    (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
  );
};

export type ModeStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Stores the one-time notice (best effort: storage can be missing or throw) and reloads. */
export const handleModeChanged = ({ reload, storage }: { reload: () => void; storage: ModeStorage | null }): void => {
  try {
    storage?.setItem(MODE_NOTICE_KEY, MODE_NOTICE);
  } catch {
    // A blocked sessionStorage loses the notice, never the reload.
  }

  reload();
};

/** The notice left by `handleModeChanged`, removed as it is read so it is shown once. */
export const readModeNotice = (storage: ModeStorage | null): string | null => {
  try {
    const notice = storage?.getItem(MODE_NOTICE_KEY) ?? null;

    if (notice !== null) storage?.removeItem(MODE_NOTICE_KEY);

    return notice;
  } catch {
    return null;
  }
};

const requestUrl = (input: RequestInfo | URL): string =>
  typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

const isModeChanged = async (response: Response): Promise<boolean> => {
  if (response.status !== 409) return false;

  try {
    const body = (await response.clone().json()) as { code?: unknown } | null;

    return body?.code === MODE_CHANGED_CODE;
  } catch {
    return false;
  }
};

/**
 * A fetch that adds `x-voone-mode` to same-origin `/api/staff/*` and `/api/admin/*` requests.
 *
 * - Every other request is passed to `fetchImpl` with the identical arguments.
 * - A header the caller already set (any case, any headers shape) is never overwritten.
 * - The caller's Request, Headers, object or tuple array is never mutated: the effective headers
 *   are copied into a new Headers and sent as `init.headers`, which is how fetch itself lets
 *   init headers replace a Request's own (so a Request without init keeps its own headers, and
 *   its body travels untouched).
 * - `mode` may be a function, read at call time, so a page re-rendered in the other mode (a
 *   `router.refresh()` after entering or leaving test mode) echoes the new mode.
 * - A guarded request answered 409 SANDBOX_MODE_CHANGED calls `onModeChanged`, at most once per
 *   wrapper however many requests are refused in parallel. The response is returned unchanged.
 */
export const withModeHeader = (
  fetchImpl: typeof fetch,
  mode: PageMode | (() => PageMode),
  options: { origin: string; onModeChanged?: () => void },
): typeof fetch => {
  let notified = false;

  const wrapped = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (!isGuardedUrl(requestUrl(input), options.origin)) {
      return fetchImpl(input, init);
    }

    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));

    if (!headers.has(MODE_HEADER)) {
      headers.set(MODE_HEADER, typeof mode === "function" ? mode() : mode);
    }

    const response = await fetchImpl(input, { ...init, headers });

    // `notified` is checked after the await: parallel refusals all reach this point together.
    if (options.onModeChanged && (await isModeChanged(response)) && !notified) {
      notified = true;
      options.onModeChanged();
    }

    return response;
  };

  return wrapped as typeof fetch;
};
