import { PERMISSIONS } from "@/lib/auth-shared";
import { creditMemberPoints } from "@/lib/member-points";
import { forwardResponse, staffFetch } from "@/lib/staff-api";
import { requirePermission } from "@/lib/staff-guard";

export async function POST(
  request: Request,
  context: { params: Promise<{ memberId: string }> },
) {
  const guard = await requirePermission(PERMISSIONS.pointsAdjust);

  if ("response" in guard) {
    return guard.response;
  }

  const { memberId } = await context.params;

  return creditMemberPoints({
    memberId,
    clinicSlug: guard.session.clinicSlug,
    input: await request.json().catch(() => null),
    staffFetch,
    forwardResponse,
  });
}
