import NextAuth from "next-auth";
import type { NextRequest } from "next/server";

import { authOptions } from "@/lib/auth";
import { nextAuthResponseClearsSandbox, sandboxClearCookieHeader } from "@/lib/sandbox-cookie";

const handler = NextAuth(authOptions);

/**
 * NextAuth, plus: signing out, and a sign-in that issues a session, also clear the `voone_sandbox`
 * cookie, so test mode never outlives the session it was entered from (the logout button also
 * calls the exit route first; this is the server-side guarantee). NextAuth builds its Response
 * with a fresh `Headers`, so appending to it is safe.
 */
async function withSandboxCleared(request: NextRequest, ctx: RouteContext<"/api/auth/[...nextauth]">) {
  const response: Response = await handler(request, ctx);
  const action = (await ctx.params).nextauth?.[0];

  if (nextAuthResponseClearsSandbox(action, response.headers.getSetCookie())) {
    response.headers.append("Set-Cookie", sandboxClearCookieHeader(process.env.NODE_ENV === "production"));
  }

  return response;
}

export { handler as GET, withSandboxCleared as POST };
