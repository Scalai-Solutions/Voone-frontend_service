import type { VooneSession } from "./auth-shared.ts";
import type { SandboxCookiePayload } from "./sandbox-cookie.ts";

/**
 * The pure decisions behind test mode ("Modo prueba"). Every input is the session (and, for the
 * overlay, a cookie payload whose signature `verifySandboxCookie` has already checked): nothing
 * from a request body, query or header can reach them, so nothing from the browser can choose
 * the clinic a call addresses.
 */

const SANDBOX_ROLES = ["owner", "manager"];

/**
 * The session with the twin as its clinic, keeping the real clinic's id and slug alongside.
 *
 * Applies only when the cookie was issued to this user, for the clinic this user logged in
 * with, and the role is owner or manager; otherwise the session is returned unchanged, i.e. it
 * stays on the REAL clinic. A session that is already a sandbox is never overlaid again.
 */
export const overlaySandbox = (session: VooneSession, payload: SandboxCookiePayload): VooneSession => {
  if (
    session.sandbox ||
    !SANDBOX_ROLES.includes(session.role) ||
    !session.userId ||
    !session.clinicId ||
    payload.userId !== session.userId ||
    payload.realClinicId !== session.clinicId
  ) {
    return session;
  }

  return {
    ...session,
    clinicId: payload.twinId,
    clinicSlug: payload.twinSlug,
    sandbox: true,
    realClinicId: session.clinicId,
    realClinicSlug: session.clinicSlug,
  };
};

export type ClinicScope = { clinicId: string; sandbox: boolean };

/**
 * The clinic a staff call is scoped to, for the `x-voone-clinic-id` / `x-voone-sandbox` headers.
 * Undefined for a Voone admin session (no clinic, its proxies name the target themselves) and
 * for no session: those calls are sent exactly as before.
 */
export const clinicScope = (session: VooneSession | null): ClinicScope | undefined => {
  if (!session || session.role === "voone_admin" || !session.clinicId) return undefined;

  return { clinicId: session.clinicId, sandbox: session.sandbox === true };
};

/**
 * The REAL clinic behind a session, for the calls that must address it even from test mode (the
 * sandbox status, enter and reset calls). For a sandbox session it is the stored real clinic,
 * and null if that is missing: never fall back to the twin's ids.
 */
export const realClinicContext = (
  session: VooneSession | null,
): { clinicId: string; clinicSlug: string } | null => {
  if (!session || session.role === "voone_admin") return null;

  if (session.sandbox) {
    return session.realClinicId && session.realClinicSlug
      ? { clinicId: session.realClinicId, clinicSlug: session.realClinicSlug }
      : null;
  }

  return session.clinicId && session.clinicSlug
    ? { clinicId: session.clinicId, clinicSlug: session.clinicSlug }
    : null;
};

/**
 * The refusal of an action that acts on the REAL user, or on something outside the twin, from a
 * test-mode session: 403 SANDBOX_ACTION_BLOCKED, the backend's own code and copy, so the UI shows
 * one message whichever side refused. Null for a real session.
 */
export const sandboxActionRefusal = (session: VooneSession): Response | null =>
  session.sandbox
    ? Response.json({ code: "SANDBOX_ACTION_BLOCKED", message: "No disponible en modo prueba." }, { status: 403 })
    : null;
