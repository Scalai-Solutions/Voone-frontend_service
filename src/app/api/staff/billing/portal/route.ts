import { forwardResponse, staffFetch } from "@/lib/staff-api";
import { requireStaffSession } from "@/lib/staff-guard";

/**
 * Opens Stripe's customer portal for the signed-in centre: card, invoices, billing details,
 * cancellation. Owner only, checked on the role itself and not on a permission: a team member
 * granted team management has a permission but must not change how the centre pays. The backend
 * checks the role again. The centre comes from the session, never from the request.
 */
export async function POST() {
  const guard = await requireStaffSession();

  if ("response" in guard) return guard.response;

  if (guard.session.role !== "owner") {
    return Response.json(
      { code: "FORBIDDEN", message: "Solo la persona propietaria del centro puede gestionar la facturación." },
      { status: 403 },
    );
  }

  return forwardResponse(
    await staffFetch(`/v1/clinics/${encodeURIComponent(guard.session.clinicId)}/billing/portal`, {
      method: "POST",
      headers: { "x-voone-role": "owner" },
    }),
  );
}
