import "server-only";

import { unstable_rethrow } from "next/navigation";

import { getCurrentSession, type VooneSession } from "@/lib/auth";
import { clinicScope, realClinicContext, type ClinicScope } from "@/lib/sandbox-session";
import { staffHeaders } from "@/lib/staff-headers";

/**
 * Server-side calls to the backend's staff surface.
 *
 * The `server-only` import is load-bearing: it makes the build fail if this module is ever
 * pulled into a client bundle, which is the difference between a secret and a published
 * one. STAFF_API_KEY is a bearer credential for every clinic's template, so it must never
 * be a NEXT_PUBLIC_ value — the browser talks to our own route handlers instead, and they
 * talk to the backend.
 */

const resolveBaseUrl = (): string => {
  // A server-only URL first, so a deployment can reach the API over its private network
  // rather than back out through the public one. Falls back to the browser's URL, which
  // keeps local development to a single variable.
  const base = process.env.VOONE_API_URL ?? process.env.NEXT_PUBLIC_VOONE_API_URL;

  if (!base) {
    throw new Error("VOONE_API_URL or NEXT_PUBLIC_VOONE_API_URL must be configured");
  }

  return base.replace(/\/$/, "");
};

/**
 * The session behind a backend call, or null. Never throws an application error: a call without a session is sent
 * as before (no clinic scope), and a sandbox call that loses its session lands without the
 * sandbox header, which the backend refuses for a twin, so it fails closed.
 */
const resolveSession = async (): Promise<VooneSession | null> => {
  try {
    return await getCurrentSession();
  } catch (error) {
    // Next's own control-flow errors (a request-time API during a prerender) must propagate.
    unstable_rethrow(error);

    return null;
  }
};

/**
 * Who is making a write, for the backend's change record.
 *
 * Writes only: reads leave no record. An unknown actor is recorded as unknown, which is better
 * than a save that fails over bookkeeping. Header values must be Latin-1 for fetch to accept
 * them, so anything else is left out.
 */
const resolveActor = (method: string | undefined, session: VooneSession | null): string | undefined => {
  if (!method || ["GET", "HEAD"].includes(method.toUpperCase())) {
    return undefined;
  }

  const email = session?.email?.trim();

  return email && /^[\x20-\x7e]+$/.test(email) ? email : undefined;
};

const send = (
  path: string,
  init: RequestInit,
  session: VooneSession | null,
  scope: ClinicScope | undefined,
): Promise<Response> =>
  fetch(`${resolveBaseUrl()}${path}`, {
    ...init,
    headers: staffHeaders({
      key: process.env.STAFF_API_KEY,
      actor: resolveActor(init.method, session),
      scope,
      extra: init.headers as Record<string, string> | undefined,
    }),
    // These are writes; a cached one would be a bug rather than an optimization.
    cache: "no-store",
  });

/**
 * A call to the backend's staff surface. For a clinic-side session it carries
 * `x-voone-clinic-id: <session clinic>` and, in test mode, `x-voone-sandbox: 1`, both from the
 * session only (the caller's headers cannot replace them). A Voone admin session is unchanged.
 *
 * Contract in a sandbox session: the backend accepts `x-voone-sandbox` on the clinic admin
 * surface only for `/v1/admin/clinics/<twin id>/*`; any other clinic-side `/v1/admin/...` path is
 * refused 403 CLINIC_SCOPE_MISMATCH. Build such paths from the session clinic (the twin), never
 * from the real clinic; for calls that must reach the real clinic use `staffFetchAsRealClinic`.
 */
export const staffFetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const session = await resolveSession();

  return send(path, init, session, clinicScope(session));
};

/**
 * A call that must address the REAL clinic even from test mode: the sandbox status, enter and
 * reset calls. The path is built from the real clinic's slug, passed to `pathFor`; the headers
 * carry the real clinic's id and never the sandbox header. Refuses (409 NO_CLINIC, the backend
 * is not called) when the session has no real clinic, rather than fall back to the twin.
 */
export const staffFetchAsRealClinic = async (
  pathFor: (realClinicSlug: string) => string,
  init: RequestInit = {},
): Promise<Response> => {
  const session = await resolveSession();
  const real = realClinicContext(session);

  if (!real) {
    return Response.json(
      { code: "NO_CLINIC", message: "La sesión no tiene una clínica asociada." },
      { status: 409 },
    );
  }

  return send(pathFor(real.clinicSlug), init, session, { clinicId: real.clinicId, sandbox: false });
};

/**
 * Marks a write as made by the Voone admin portal, for routes the backend shares with the
 * clinic's own self-service saves (`PATCH /v1/admin/clinics/:id`): without this header the
 * backend ignores the privileged fields (plan, active flag, quota). Only the admin proxy
 * handlers, after `requireAdminSession`, may send it. It is exactly as trustworthy as the
 * staff key that travels with it. Pass it as `init.headers`, which staffFetch spreads last.
 */
export const ADMIN_ACTOR_HEADERS = { "x-actor-role": "voone_admin" } as const;

/**
 * Response headers the browser needs and the backend sets on purpose. X-Total-Count is the
 * number of members matching a list request, which the members screen pages by; X-Real-Count and
 * X-Test-Count split that total into real and test members.
 */
const FORWARDED_HEADERS = ["X-Total-Count", "X-Real-Count", "X-Test-Count"] as const;

/**
 * Forwards the backend's status and body unchanged.
 *
 * Deliberately transparent: the backend's 422 messages are the Spanish copy the form
 * displays, and its 409 on a second template is meaningful to the dashboard. Collapsing
 * them into a generic failure here would throw away the half of the design that makes
 * those errors useful. Nothing is added, so nothing new can leak; of the backend's own headers
 * only Content-Type and the short list above are passed on.
 */
export const forwardResponse = async (response: Response): Promise<Response> => {
  /**
   * 204, 205 and 304 are null-body statuses: the fetch Response constructor throws
   * "Invalid response status code" if the body is anything but null — including the
   * empty string text() returns. A successful delete (204) therefore crashed this
   * proxy AFTER the backend had already deleted the clinic, surfacing to the admin
   * panel as a 500 on a delete that had in fact succeeded.
   */
  if (response.status === 204 || response.status === 205 || response.status === 304) {
    return new Response(null, { status: response.status });
  }

  const body = await response.text();
  const headers = new Headers({
    "Content-Type": response.headers.get("Content-Type") ?? "application/json",
  });

  for (const name of FORWARDED_HEADERS) {
    const value = response.headers.get(name);

    if (value !== null) headers.set(name, value);
  }

  return new Response(body, { status: response.status, headers });
};
