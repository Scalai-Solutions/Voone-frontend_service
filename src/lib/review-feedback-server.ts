import "server-only";

import type { VooneSession } from "@/lib/auth-shared";
import { staffFetch } from "@/lib/staff-api";

/**
 * Whether the dashboard menu shows Opiniones: once the clinic has switched the review request's
 * rating page on, and from then on, so its ratings stay reachable if it is switched off again.
 * A clinic that never opted in sees its menu exactly as before.
 *
 * Asks the backend's read-only status route, never the settings read, which creates a settings
 * row when there is none. Never throws: a failed read hides the entry rather than breaking the
 * dashboard, and the page itself stays reachable by its address.
 */
export const showsReviewFeedback = async (session: VooneSession): Promise<boolean> => {
  try {
    const response = await staffFetch(
      `/v1/clinics/${encodeURIComponent(session.clinicId)}/review-feedback/status`,
      {
        method: "GET",
        // The same session headers the staff proxy forwards; the backend checks the clinic and
        // the Comunicaciones permission from them.
        headers: {
          "x-voone-user-id": session.userId,
          "x-voone-role": session.role,
          "x-voone-clinic-id": session.clinicId,
          "x-voone-permissions": session.permissions.join(","),
        },
      },
    );

    if (!response.ok) return false;

    const status = (await response.json()) as { everEnabled?: unknown };

    return status.everEnabled === true;
  } catch {
    return false;
  }
};
