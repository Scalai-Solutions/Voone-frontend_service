import "server-only";

import type { BillingStatusView } from "@/lib/billing";
import { adminApiFetch } from "@/lib/admin-api-proxy";
import { staffFetch } from "@/lib/staff-api";

/**
 * A centre's billing status for the dashboard banner and the admin panel. Never throws: a failed
 * read shows no banner rather than breaking the page, because the dashboard must keep working
 * when billing cannot be read. `id` is the clinic's id or slug; the backend accepts either.
 */
export const getClinicBilling = async (id: string): Promise<BillingStatusView | null> => {
  try {
    const response = await staffFetch(`/v1/clinics/${encodeURIComponent(id)}/billing`, { method: "GET" });

    return response.ok ? ((await response.json()) as BillingStatusView) : null;
  } catch {
    return null;
  }
};

/**
 * The same for the admin pages, by clinic id and through the admin route: the public one answers 404
 * for a centre that is not active yet, and payment is taken before activation. Admin pages only.
 */
export const getAdminClinicBilling = async (clinicId: string): Promise<BillingStatusView | null> => {
  try {
    const response = await adminApiFetch(`/v1/admin/clinics/${encodeURIComponent(clinicId)}/billing`, {
      method: "GET",
    });

    return response.ok ? ((await response.json()) as BillingStatusView) : null;
  } catch {
    return null;
  }
};
