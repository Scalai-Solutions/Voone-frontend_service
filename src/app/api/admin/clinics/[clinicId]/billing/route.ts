import { adminApiFetch, invalidRequest, rejectBadIds } from "@/lib/admin-api-proxy";
import { forwardResponse } from "@/lib/staff-api";
import { requireAdminSession } from "@/lib/staff-guard";

/**
 * Sets or clears the date from which a centre that was already live before billing must pay.
 * Until it is set the centre is untouched; the 14 days of grace count from this date.
 */
export async function PATCH(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  const guard = await requireAdminSession();

  if ("response" in guard) return guard.response;

  const { clinicId } = await context.params;
  const bad = rejectBadIds(clinicId);

  if (bad) return bad;

  const body = (await request.json().catch(() => null)) as { billingStartsAt?: unknown } | null;
  const value = body?.billingStartsAt;

  if (value !== null && (typeof value !== "string" || Number.isNaN(Date.parse(value)))) {
    return invalidRequest("La fecha de inicio de cobro no es válida.");
  }

  return forwardResponse(
    await adminApiFetch(`/v1/admin/clinics/${encodeURIComponent(clinicId)}/billing`, {
      method: "PATCH",
      body: JSON.stringify({ billingStartsAt: value === null ? null : new Date(value as string).toISOString() }),
    }),
  );
}
