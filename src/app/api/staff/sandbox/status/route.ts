import { forwardResponse, staffFetchAsRealClinic } from "@/lib/staff-api";
import { requireSandboxSession } from "@/lib/staff-guard";

/**
 * Whether test mode is available for the signed-in centre and whether its twin exists, plus
 * `inSandbox`: whether this session is in test mode now. Asked of the REAL clinic (its slug and
 * id, no sandbox header) even from test mode; the clinic comes from the session, never from the
 * request. Backend errors pass through unchanged.
 */
export async function GET() {
  const guard = await requireSandboxSession();

  if ("response" in guard) return guard.response;

  const response = await staffFetchAsRealClinic(
    (realSlug) => `/v1/clinics/${encodeURIComponent(realSlug)}/sandbox`,
    { method: "GET", headers: { "x-voone-role": guard.role } },
  );

  if (!response.ok) return forwardResponse(response);

  const text = await response.text();
  let body: unknown;

  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return forwardResponse(new Response(text, { status: response.status, headers: response.headers }));
  }

  return Response.json(
    { ...(body as Record<string, unknown>), inSandbox: guard.session.sandbox === true },
    { status: response.status },
  );
}
