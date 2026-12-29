import { forwardValidatedWrite, rejectBadIds } from "@/lib/admin-api-proxy";
import { parsePricePatch } from "@/lib/billing-prices";
import { requireAdminSession } from "@/lib/staff-guard";

/**
 * Sets or clears a centre's own monthly and/or yearly price (euros before IVA, as cents). Only the
 * two validated keys are forwarded, never the browser's body; the backend answers with the prices.
 */
export async function PATCH(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  const guard = await requireAdminSession();

  if ("response" in guard) return guard.response;

  const { clinicId } = await context.params;
  const bad = rejectBadIds(clinicId);

  if (bad) return bad;

  return forwardValidatedWrite(
    request,
    `/v1/admin/clinics/${encodeURIComponent(clinicId)}/billing/prices`,
    "PATCH",
    parsePricePatch,
  );
}
