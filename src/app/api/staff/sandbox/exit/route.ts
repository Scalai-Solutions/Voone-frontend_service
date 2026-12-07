import { cookies } from "next/headers";

import { SANDBOX_COOKIE_NAME, sandboxCookieOptions } from "@/lib/sandbox-cookie";
import { requireSandboxSession } from "@/lib/staff-guard";

/**
 * Leaves test mode by clearing the `voone_sandbox` cookie. Works from a test-mode session and is
 * harmless from a real one. The twin and its data stay; the backend is not called.
 */
export async function POST() {
  const guard = await requireSandboxSession();

  if ("response" in guard) return guard.response;

  (await cookies()).set(
    SANDBOX_COOKIE_NAME,
    "",
    sandboxCookieOptions(process.env.NODE_ENV === "production", { clear: true }),
  );

  return Response.json({ inSandbox: false });
}
