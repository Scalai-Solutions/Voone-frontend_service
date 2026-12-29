import { adminApiFetch, rejectBadIds } from "@/lib/admin-api-proxy";
import { forwardResponse } from "@/lib/staff-api";
import { requireAdminSession } from "@/lib/staff-guard";

/**
 * Moves the centre's current subscription to its current prices, from the next renewal on. The
 * backend answers 409 when there is no active or past-due subscription; that is passed through.
 */
export async function POST(_request: Request, context: { params: Promise<{ clinicId: string }> }) {
  const guard = await requireAdminSession();

  if ("response" in guard) return guard.response;

  const { clinicId } = await context.params;
  const bad = rejectBadIds(clinicId);

  if (bad) return bad;

  return forwardResponse(
    await adminApiFetch(`/v1/admin/clinics/${encodeURIComponent(clinicId)}/billing/prices/apply`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  );
}
