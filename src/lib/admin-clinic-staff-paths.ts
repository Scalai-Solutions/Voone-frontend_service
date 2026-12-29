/**
 * Which clinic routes, with which methods, the admin's per-clinic proxy
 * (`/api/admin/clinics/:clinicId/staff/...`) may forward: exactly what the members screens
 * (list, profile, visit panel, audiences) and the communications screen (manual sends and their
 * status) call, and nothing else. Anything else answers 404.
 *
 * Same matcher as onboarding-proxy-paths.ts: each pattern is the path split into segments, and
 * `*` stands for exactly one non-empty segment.
 */
const ALLOWED: Array<{ pattern: string[]; methods: string[] }> = [
  { pattern: ["members"], methods: ["GET"] },
  { pattern: ["members", "*"], methods: ["GET", "PATCH", "DELETE"] },
  { pattern: ["members", "*", "points"], methods: ["POST"] },
  { pattern: ["members", "*", "pass"], methods: ["POST"] },
  { pattern: ["members", "*", "visits"], methods: ["POST"] },
  // Taking back a visit recorded by mistake; the backend scopes it to the clinic in the path.
  { pattern: ["visits", "*", "void"], methods: ["POST"] },
  { pattern: ["members", "*", "rewards"], methods: ["GET"] },
  { pattern: ["members", "*", "rewards", "*", "redeem"], methods: ["POST"] },
  { pattern: ["members", "*", "bonos"], methods: ["GET"] },
  { pattern: ["members", "*", "bonos", "*", "cancel"], methods: ["POST"] },
  { pattern: ["bonos"], methods: ["GET"] },
  { pattern: ["catalog"], methods: ["GET"] },
  { pattern: ["program"], methods: ["GET"] },
  // Keyed by clinic id on the backend; the route also checks it is this clinic's id.
  { pattern: ["clinics", "*", "audiences"], methods: ["GET", "POST"] },
  { pattern: ["clinics", "*", "audiences", "*"], methods: ["DELETE"] },
  // Manual messages sent on the clinic's behalf; same clinic-id check as audiences.
  {
    pattern: ["clinics", "*", "notifications", "broadcast"],
    methods: ["POST"],
  },
  { pattern: ["clinics", "*", "notifications", "segment"], methods: ["POST"] },
  // A send's delivery status. Keyed by notification id: the route checks it is this clinic's.
  { pattern: ["notifications", "*"], methods: ["GET"] },
];

/**
 * The member edit (`PATCH members/:id`). The admin proxy rebuilds this body from a fixed list of
 * fields (`pickMemberPatch`) instead of forwarding the browser's text, so `isTest` and any other
 * key cannot ride along.
 */
export const isMemberPatchPath = (segments: string[], method: string): boolean =>
  method.toUpperCase() === "PATCH" &&
  segments.length === 2 &&
  segments[0] === "members" &&
  segments[1].length > 0;

export const isForwardableClinicStaffPath = (
  segments: string[],
  method: string,
): boolean =>
  ALLOWED.some(
    ({ pattern, methods }) =>
      methods.includes(method.toUpperCase()) &&
      pattern.length === segments.length &&
      pattern.every((part, i) =>
        part === "*" ? segments[i].length > 0 : part === segments[i],
      ),
  );
