/**
 * The headers of a call to the backend's staff surface.
 *
 * `key` (the shared staff key) and `actor` (the signed-in email, writes only) come from the
 * server's own environment and session, and they win over anything in `extra`: a caller that
 * passes `x-actor` or `x-voone-staff-key` cannot replace them. Matching is case-insensitive,
 * because HTTP header names are. `x-actor-role` is not protected here: the change-request
 * handlers set it from the session's role, and never from the browser's request.
 *
 * `scope` is the clinic a CLINIC-side session (owner, manager, staff) is scoped to, from
 * `clinicScope(session)`. When present, `x-voone-clinic-id` is always that clinic and
 * `x-voone-sandbox: 1` is sent only in test mode; both become reserved, so `extra` can neither
 * replace nor add them. The backend refuses a call whose headers do not match the clinic it
 * addresses, which is what keeps a test-mode call off the real clinic. With no scope (a Voone
 * admin session, whose proxies name the target clinic themselves) nothing changes.
 */
const RESERVED = ["x-voone-staff-key", "x-actor"];
const SCOPE_RESERVED = ["x-voone-clinic-id", "x-voone-sandbox"];

export const staffHeaders = ({
  key,
  actor,
  scope,
  extra = {},
}: {
  key?: string;
  actor?: string;
  scope?: { clinicId: string; sandbox: boolean };
  extra?: Record<string, string>;
}): Record<string, string> => {
  const reserved = scope ? [...RESERVED, ...SCOPE_RESERVED] : RESERVED;
  const kept = Object.fromEntries(
    Object.entries(extra).filter(
      ([name]) => !reserved.includes(name.toLowerCase()),
    ),
  );

  return {
    "Content-Type": "application/json",
    ...kept,
    ...(key ? { "x-voone-staff-key": key } : {}),
    ...(actor ? { "x-actor": actor } : {}),
    ...(scope ? { "x-voone-clinic-id": scope.clinicId } : {}),
    ...(scope?.sandbox ? { "x-voone-sandbox": "1" } : {}),
  };
};
