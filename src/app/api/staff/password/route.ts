import { forwardResponse, staffFetch } from "@/lib/staff-api";
import { sandboxActionRefusal } from "@/lib/sandbox-session";
import { requireStaffSession } from "@/lib/staff-guard";

export async function POST(request: Request) {
  const guard = await requireStaffSession();

  if ("response" in guard) {
    return guard.response;
  }

  // The backend changes the password of the user in x-voone-user-id, which is the REAL user even
  // in test mode: a sandbox must not reach it. Refused before the body is read.
  const blocked = sandboxActionRefusal(guard.session);

  if (blocked) {
    return blocked;
  }

  const body = await request.text();

  return forwardResponse(
    await staffFetch("/v1/auth/password", {
      method: "POST",
      body,
      headers: {
        "x-voone-user-id": guard.session.userId,
        "x-voone-role": guard.session.role,
        "x-voone-clinic-id": guard.session.clinicId,
        "x-voone-permissions": guard.session.permissions.join(","),
      },
    }),
  );
}
