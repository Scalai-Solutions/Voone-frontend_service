import { PERMISSIONS } from "@/lib/auth-shared";
import { kindQuery } from "@/lib/member-kind";
import { forwardResponse, staffFetch } from "@/lib/staff-api";
import { requirePermission } from "@/lib/staff-guard";

/**
 * The tiers the clinic's members are shown under, with a count each; clinic from the session.
 * Only `kind` (all, real or test) of the query is forwarded, never the rest of it.
 */
export async function GET(request: Request) {
  const guard = await requirePermission(PERMISSIONS.membersManage);

  if ("response" in guard) {
    return guard.response;
  }

  const response = await staffFetch(
    `/v1/clinics/${encodeURIComponent(guard.session.clinicSlug)}/members/tiers${kindQuery(new URL(request.url).search)}`,
    { method: "GET" },
  );

  return forwardResponse(response);
}
