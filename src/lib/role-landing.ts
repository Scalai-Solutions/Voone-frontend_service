import type { Role } from "./auth-shared.ts";
import { safeCallbackPath } from "./safe-callback-path.ts";

/** Where a signed-in role belongs: Voone staff run /admin, every clinic role runs /dashboard. */
export const landingPathFor = (role: Role): "/admin" | "/dashboard" =>
  role === "voone_admin" ? "/admin" : "/dashboard";

const inArea = (path: string, area: string) => {
  const pathEnd = path.search(/[?#]/);
  const pathname = pathEnd === -1 ? path : path.slice(0, pathEnd);

  return pathname === area || pathname.startsWith(`${area}/`);
};

/**
 * The login's destination: the safe `callbackUrl` when this role can open it, otherwise the role's
 * own landing. A clinic login that arrived with `callbackUrl=/admin` (a saved link, an earlier
 * bounce) used to end on the admin-only panel; the same goes the other way for Voone staff.
 */
export const roleCallbackPath = (callbackUrl: string | undefined, role: Role): string => {
  const landing = landingPathFor(role);
  const path = safeCallbackPath(callbackUrl, landing);
  const otherArea = landing === "/admin" ? "/dashboard" : "/admin";

  return inArea(path, otherArea) ? landing : path;
};
