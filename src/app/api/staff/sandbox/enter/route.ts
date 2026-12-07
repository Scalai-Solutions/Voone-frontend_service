import { cookies } from "next/headers";

import {
  SANDBOX_COOKIE_MAX_AGE_SECONDS,
  SANDBOX_COOKIE_NAME,
  sandboxCookieOptions,
  signSandboxCookie,
} from "@/lib/sandbox-cookie";
import { forwardResponse, staffFetchAsRealClinic } from "@/lib/staff-api";
import { requireSandboxSession } from "@/lib/staff-guard";

/**
 * Enters test mode: asks the backend to resolve (or create) the REAL clinic's twin, then sets
 * the signed `voone_sandbox` cookie that `getCurrentSession` overlays. The real clinic and the
 * user come from the session, the twin from the backend's answer; nothing is read from the
 * request. Without NEXTAUTH_SECRET there is no way to sign the cookie, so it refuses (503)
 * rather than set an unsigned one. Backend errors pass through unchanged.
 */
export async function POST() {
  const guard = await requireSandboxSession();

  if ("response" in guard) return guard.response;

  const { session, role } = guard;

  if (session.sandbox) {
    return Response.json(
      { code: "ALREADY_IN_SANDBOX", message: "Ya estás en modo prueba." },
      { status: 409 },
    );
  }

  const secret = process.env.NEXTAUTH_SECRET;

  if (!secret) {
    return Response.json(
      { code: "SANDBOX_UNAVAILABLE", message: "El modo prueba no está disponible." },
      { status: 503 },
    );
  }

  const response = await staffFetchAsRealClinic(
    (realSlug) => `/v1/clinics/${encodeURIComponent(realSlug)}/sandbox/enter`,
    { method: "POST", headers: { "x-voone-role": role } },
  );

  if (!response.ok) return forwardResponse(response);

  const text = await response.text();
  let twin: { id?: unknown; slug?: unknown } | undefined;

  try {
    twin = (JSON.parse(text) as { twin?: { id?: unknown; slug?: unknown } } | null)?.twin;
  } catch {
    twin = undefined;
  }

  if (!twin || typeof twin.id !== "string" || !twin.id || typeof twin.slug !== "string" || !twin.slug) {
    return Response.json(
      { code: "BAD_GATEWAY", message: "Respuesta inesperada del servidor." },
      { status: 502 },
    );
  }

  (await cookies()).set(
    SANDBOX_COOKIE_NAME,
    signSandboxCookie(
      {
        userId: session.userId,
        realClinicId: session.clinicId,
        twinId: twin.id,
        twinSlug: twin.slug,
        expiresAt: Date.now() + SANDBOX_COOKIE_MAX_AGE_SECONDS * 1000,
      },
      secret,
    ),
    sandboxCookieOptions(process.env.NODE_ENV === "production"),
  );

  return forwardResponse(new Response(text, { status: response.status, headers: response.headers }));
}
