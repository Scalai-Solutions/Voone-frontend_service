import { adminApiFetch, invalidRequest, rejectBadIds } from "@/lib/admin-api-proxy";
import { forwardResponse } from "@/lib/staff-api";
import { requireAdminSession } from "@/lib/staff-guard";

/** Creates a payment link for a centre. The link is returned once and cannot be read back. */
export async function POST(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  const guard = await requireAdminSession();

  if ("response" in guard) return guard.response;

  const { clinicId } = await context.params;
  const bad = rejectBadIds(clinicId);

  if (bad) return bad;

  const body = (await request.json().catch(() => ({}))) as { includesOnboarding?: unknown };

  if (body.includesOnboarding !== undefined && typeof body.includesOnboarding !== "boolean") {
    return invalidRequest("includesOnboarding debe ser verdadero o falso.");
  }

  return forwardResponse(
    await adminApiFetch(`/v1/admin/clinics/${encodeURIComponent(clinicId)}/billing/invites`, {
      method: "POST",
      body: JSON.stringify({ includesOnboarding: body.includesOnboarding ?? false }),
    }),
  );
}
