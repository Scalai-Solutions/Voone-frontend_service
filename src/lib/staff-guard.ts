import "server-only";

import { headers } from "next/headers";

import {
  changeRequestRole,
  gateServiceWrite,
  type TicketRole,
} from "@/lib/change-request-guard";
import {
  PERMISSIONS,
  getCurrentSession,
  hasPermission,
  isDashboardRole,
  type Permission,
  type VooneSession,
} from "@/lib/auth";
import { MODE_HEADER, modeRefusal } from "@/lib/sandbox-mode";

/**
 * The stale-tab check (ruling R11, see sandbox-mode.ts): a request whose `x-voone-mode` header
 * says the page was rendered in the other mode than the session is now in is refused 409
 * SANDBOX_MODE_CHANGED, and a malformed header 400 INVALID_MODE, before any other check. An
 * absent header passes. Every clinic guard goes through `requireStaffSession`, and the admin
 * guard calls this itself, so each request is checked exactly once.
 */
const checkPageMode = async (session: VooneSession | null): Promise<Response | null> =>
  modeRefusal((await headers()).get(MODE_HEADER), session);

/**
 * The session behind a staff route handler, or a Response to return instead.
 *
 * Every staff handler resolves the clinic from this rather than from the request body, so
 * a signed-in member of one clinic cannot act on another by changing a payload. That is
 * the actual protection here; the shared key only proves the call came from this app.
 */
export const requireStaffSession = async (): Promise<
  { session: VooneSession } | { response: Response }
> => {
  const session = await getCurrentSession();
  const modeChanged = await checkPageMode(session);

  if (modeChanged) {
    return { response: modeChanged };
  }

  if (!session || !isDashboardRole(session.role)) {
    return {
      response: Response.json(
        { code: "FORBIDDEN", message: "Forbidden" },
        { status: 403 },
      ),
    };
  }

  if (!session.clinicSlug || !session.clinicId) {
    // A session without a clinic cannot be scoped, and guessing one would be worse than
    // refusing. Distinct from the 403 so a misconfigured session is diagnosable.
    return {
      response: Response.json(
        {
          code: "NO_CLINIC",
          message: "La sesión no tiene una clínica asociada.",
        },
        { status: 409 },
      ),
    };
  }

  return { session };
};

/**
 * The session behind an admin route handler, or a Response to return instead.
 *
 * Separate from requireStaffSession because these are different things: a clinic's staff
 * act on their own clinic, while Voone staff act across all of them. The admin account
 * deliberately has no clinic, so requireStaffSession refuses it — an administrator cannot
 * perform a clinic's own writes by accident.
 */
export const requirePermission = async (
  permission: Permission,
): Promise<{ session: VooneSession } | { response: Response }> => {
  const guard = await requireStaffSession();

  if ("response" in guard) {
    return guard;
  }

  if (!hasPermission(guard.session, permission)) {
    return {
      response: Response.json(
        { code: "FORBIDDEN", message: "Permiso insuficiente." },
        { status: 403 },
      ),
    };
  }

  return guard;
};

export const requireAdminSession = async (): Promise<
  { session: VooneSession } | { response: Response }
> => {
  const session = await getCurrentSession();
  const modeChanged = await checkPageMode(session);

  if (modeChanged) {
    return { response: modeChanged };
  }

  if (!session || session.role !== "voone_admin") {
    return {
      response: Response.json(
        { code: "FORBIDDEN", message: "Forbidden" },
        { status: 403 },
      ),
    };
  }

  return { session };
};

/**
 * The session behind a change-request route handler, with the role to send to the backend.
 *
 * Clinic-edit permission AND the owner or manager role: a team member granted clinic-edit
 * passes the permission check but is not one of the roles the backend accepts for tickets,
 * and Voone admins are already turned away by `requireStaffSession`.
 */
export const requireChangeRequestSession = async (): Promise<
  { session: VooneSession; role: TicketRole } | { response: Response }
> => {
  const guard = await requirePermission(PERMISSIONS.clinicEdit);

  if ("response" in guard) {
    return guard;
  }

  const role = changeRequestRole(guard.session);

  if (!role) {
    return {
      response: Response.json(
        {
          code: "FORBIDDEN",
          message: "Solo el propietario o un gestor pueden solicitar cambios.",
        },
        { status: 403 },
      ),
    };
  }

  return { session: guard.session, role };
};

/**
 * The guard for a write to the centre's treatments or bono plans.
 *
 * Services change only through a change request that Voone resolves, so the clinic's own
 * write routes answer 403 USE_CHANGE_REQUEST to every clinic session, whatever its permission
 * (see `serviceWriteRefusal`). Reads, the visit screens and the member-level bono flows
 * (cancel, consumption) are untouched. Runs before the body is read, so a refused write
 * costs nothing.
 */
export const requireServiceWriteAllowed = async (): Promise<
  { session: VooneSession } | { response: Response }
> => {
  const guard = await requirePermission(PERMISSIONS.clinicEdit);

  if ("response" in guard) {
    return guard;
  }

  const refusal = gateServiceWrite(guard.session);

  if (refusal) {
    return { response: Response.json(refusal, { status: 403 }) };
  }

  return guard;
};

const OWNER_OR_MANAGER_REFUSAL = "Solo el propietario o un gestor pueden hacer esto.";

const ownerOrManagerGuard = async (
  message: string,
): Promise<{ session: VooneSession; role: TicketRole } | { response: Response }> => {
  const guard = await requireStaffSession();

  if ("response" in guard) {
    return guard;
  }

  // A literal role check, not a permission: a team member granted a permission is still not one
  // of the roles these routes accept (the same check as the change-request guard).
  const role = changeRequestRole(guard.session);

  if (!role) {
    return {
      response: Response.json({ code: "FORBIDDEN", message }, { status: 403 }),
    };
  }

  return { session: guard.session, role };
};

/**
 * The guard for routes only the owner or a manager may use (adding a test member): a clinic
 * session whose role is owner or manager. The role is what handlers send as `x-voone-role`.
 * The session comes from the cookie, not from `request`, which is accepted so handlers pass the
 * request they were given and the guard can grow a request-derived check without a signature
 * change.
 */
export const requireOwnerOrManagerSession = async (
  request?: Request,
): Promise<{ session: VooneSession; role: TicketRole } | { response: Response }> => {
  void request;

  return ownerOrManagerGuard(OWNER_OR_MANAGER_REFUSAL);
};

/**
 * The guard for the test-mode ("Modo prueba") routes: the same owner-or-manager check as
 * `requireOwnerOrManagerSession`, with the test-mode refusal copy.
 */
export const requireSandboxSession = async (): Promise<
  { session: VooneSession; role: TicketRole } | { response: Response }
> => ownerOrManagerGuard("Solo el propietario o un gestor pueden usar el modo prueba.");
