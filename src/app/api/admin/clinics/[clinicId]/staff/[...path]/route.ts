import {
  adminApiFetch,
  invalidRequest,
  readCappedText,
  rejectBadIds,
  resolveClinicSlug,
} from "@/lib/admin-api-proxy";
import { parseJson } from "@/lib/change-request-parsers";
import { isForwardableClinicStaffPath, isMemberPatchPath } from "@/lib/admin-clinic-staff-paths";
import { forwardResponse } from "@/lib/staff-api";
import { requireAdminSession } from "@/lib/staff-guard";
import { pickMemberPatch } from "@/lib/test-member-body";

type Context = { params: Promise<{ clinicId: string; path: string[] }> };

const notFound = () =>
  Response.json({ code: "NOT_FOUND", message: "Not found" }, { status: 404 });

/**
 * A clinic's members, for Voone administrators: the same calls the clinic dashboard makes
 * through /api/staff (list, profile, points, visits, rewards, bonos, audiences), for the clinic
 * named in the URL instead of the one in the session.
 *
 * The backend's clinic routes are keyed by slug and trust the staff key, so the clinic is looked
 * up from the id here, after the admin session is checked. The path is allowlisted (see
 * admin-clinic-staff-paths.ts) so that "any clinic" never becomes "any backend route".
 */
const forward = async (request: Request, context: Context) => {
  const guard = await requireAdminSession();

  if ("response" in guard) return guard.response;

  const { clinicId, path } = await context.params;
  const badId = rejectBadIds(clinicId, ...path);

  // 404 rather than 403: the answer does not confirm that a backend route exists there.
  if (badId || !isForwardableClinicStaffPath(path, request.method)) return notFound();

  let body: string | undefined;

  if (request.method !== "GET" && request.method !== "DELETE") {
    const read = await readCappedText(request);

    if ("response" in read) return read.response;

    body = read.text || undefined;

    // A member edit forwards only the edit form's fields. The test flag is set once, at creation,
    // and no body from the browser may flip it (see pickMemberPatch).
    if (isMemberPatchPath(path, request.method)) {
      const parsed = parseJson(read.text);
      const picked = parsed.ok ? pickMemberPatch(parsed.value) : null;

      if (!picked) return invalidRequest("Invalid request body");

      body = JSON.stringify(picked);
    }
  }

  const search = new URL(request.url).search;
  const adminHeaders = {
    "x-voone-role": "VOONE_ADMIN",
    "x-voone-user-id": guard.session.userId,
    "x-voone-clinic-id": clinicId,
  };
  // A manual send's key, so a retried click does not send twice.
  const idempotencyKey = request.headers.get("Idempotency-Key");

  // Audiences are keyed by clinic id and check the caller's role; VOONE_ADMIN may act on any
  // clinic. Only this clinic's audiences, whatever id the browser put in the path.
  if (path[0] === "clinics") {
    if (path[1] !== clinicId) return notFound();

    return forwardResponse(
      await adminApiFetch(`/v1/${path.map(encodeURIComponent).join("/")}${search}`, {
        method: request.method,
        body,
        headers: {
          ...adminHeaders,
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        },
      }),
    );
  }

  // A send's status, keyed by notification id alone. The backend lets VOONE_ADMIN read any
  // clinic's notification, so answer only for one that belongs to the clinic in the URL.
  if (path[0] === "notifications") {
    const response = await adminApiFetch(`/v1/notifications/${encodeURIComponent(path[1])}`, {
      method: "GET",
      headers: adminHeaders,
    });

    if (!response.ok) return forwardResponse(response);

    const data = (await response
      .clone()
      .json()
      .catch(() => null)) as { notification?: { clinicId?: string } } | null;

    if (data?.notification?.clinicId !== clinicId) return notFound();

    return forwardResponse(response);
  }

  const clinic = await resolveClinicSlug(clinicId);

  if ("response" in clinic) return clinic.response;

  const clinicBase = `/v1/clinics/${encodeURIComponent(clinic.slug)}`;
  const response = await adminApiFetch(
    `${clinicBase}/${path.map(encodeURIComponent).join("/")}${search}`,
    { method: request.method, body },
  );

  // Manual points: the backend's clinic route checks the member is this clinic's and answers a
  // summary; the profile reads the directory's member shape, so answer that, as the staff
  // route does.
  if (path[2] === "points" && response.ok) {
    return forwardResponse(
      await adminApiFetch(`${clinicBase}/members/${encodeURIComponent(path[1])}`, {
        method: "GET",
      }),
    );
  }

  return forwardResponse(response);
};

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
