import "server-only";

import { LAYOUT_READ_TIMEOUT_MS, readWithTimeout } from "@/lib/bounded-read";
import { parseSandboxStatus, type SandboxStatus } from "@/lib/sandbox-ui";
import { staffFetchAsRealClinic } from "@/lib/staff-api";

/**
 * Whether test mode ("Modo prueba") is available for the signed-in centre and whether its twin is
 * stale, for the dashboard layout (the menu entry and the banner's stale line). Asked of the REAL
 * clinic even from test mode, with the real clinic's id and no sandbox header, so the answer is
 * the same on both sides. Never throws: any failure (a refusal, a network error, a body that is
 * not the expected object, no answer within LAYOUT_READ_TIMEOUT_MS) is null, which shows no menu entry and no stale line, because the
 * dashboard must keep working when this cannot be read.
 *
 * Only owners and managers can use test mode, so only they are asked (`role` comes from the
 * session); the backend refuses the others anyway, and this saves them a call per page.
 */
export const getSandboxStatus = async (role: string): Promise<SandboxStatus | null> => {
  if (role !== "owner" && role !== "manager") return null;

  // Bounded: this is on the critical path of every dashboard load for owners and managers, so a
  // hung or slow endpoint (a centre where the feature is off) costs the timeout, not the page.
  return readWithTimeout(
    (signal) =>
      staffFetchAsRealClinic(
        (realSlug) => `/v1/clinics/${encodeURIComponent(realSlug)}/sandbox`,
        { method: "GET", headers: { "x-voone-role": role }, signal },
      ),
    async (response) => parseSandboxStatus(await response.json()),
    LAYOUT_READ_TIMEOUT_MS,
  );
};
