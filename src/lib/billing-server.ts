import "server-only";

import type { BillingStatusView } from "@/lib/billing";
import { LAYOUT_READ_TIMEOUT_MS, readWithTimeout } from "@/lib/bounded-read";
import { adminApiFetch } from "@/lib/admin-api-proxy";
import { staffFetch } from "@/lib/staff-api";

/**
 * A centre's billing status for the dashboard banner and the admin panel. Never throws: a failed
 * read shows no banner rather than breaking the page, because the dashboard must keep working
 * when billing cannot be read. `id` is the clinic's id or slug; the backend accepts either.
 */
export const getClinicBilling = async (id: string): Promise<BillingStatusView | null> => {
  // Bounded like the sandbox status: both are read on every dashboard load, and a timeout is null
  // exactly as an error is.
  return readWithTimeout(
    (signal) => staffFetch(`/v1/clinics/${encodeURIComponent(id)}/billing`, { method: "GET", signal }),
    async (response) => (await response.json()) as BillingStatusView,
    LAYOUT_READ_TIMEOUT_MS,
  );
};

const ADMIN_BILLING_READ_TIMEOUT_MS = 10_000;

/**
 * The same for the admin pages, by clinic id and through the admin route: the public one answers 404
 * for a centre that is not active yet, and payment is taken before activation. Admin pages only.
 */
export const getAdminClinicBilling = async (clinicId: string): Promise<BillingStatusView | null> => {
  try {
    const response = await adminApiFetch(`/v1/admin/clinics/${encodeURIComponent(clinicId)}/billing`, {
      method: "GET",
      // Generous: the backend bounds its own Stripe read, so this only stops a hung connection.
      signal: AbortSignal.timeout(ADMIN_BILLING_READ_TIMEOUT_MS),
    });

    return response.ok ? ((await response.json()) as BillingStatusView) : null;
  } catch {
    return null;
  }
};
