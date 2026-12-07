import { forwardResponse, staffFetchAsRealClinic } from "@/lib/staff-api";
import { requireSandboxSession } from "@/lib/staff-guard";

/**
 * Wipes the twin's data and copies the real clinic again. Addressed to the REAL clinic (its slug
 * and id, no sandbox header), so it works from a real or a test-mode session; the cookie stays,
 * because the twin keeps its id. Backend errors (404 SANDBOX_NOT_FOUND with no twin, ...) pass
 * through unchanged.
 */
export async function POST() {
  const guard = await requireSandboxSession();

  if ("response" in guard) return guard.response;

  return forwardResponse(
    await staffFetchAsRealClinic(
      (realSlug) => `/v1/clinics/${encodeURIComponent(realSlug)}/sandbox/reset`,
      { method: "POST", headers: { "x-voone-role": guard.role } },
    ),
  );
}
