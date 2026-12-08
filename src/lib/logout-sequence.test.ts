import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { LOGIN_PATH, runLogout, type LogoutDeps } from "./logout-sequence.ts";

const recorder = (exitSandbox: LogoutDeps["exitSandbox"], timeoutMs?: number) => {
  const calls: string[] = [];
  const deps: LogoutDeps = {
    clearDevCookies: () => {
      calls.push("clearDevCookies");
    },
    exitSandbox: (signal) => {
      calls.push("exit");
      return exitSandbox(signal);
    },
    signOut: async () => {
      calls.push("signOut");
    },
    assign: (url) => {
      calls.push(`assign:${url}`);
    },
    timeoutMs,
  };

  return { calls, deps };
};

describe("runLogout", () => {
  it("leaves test mode first, then signs out, then loads the login page fully", async () => {
    const { calls, deps } = recorder(async () => new Response(null, { status: 200 }));

    await runLogout(deps);

    assert.deepEqual(calls, ["clearDevCookies", "exit", "signOut", `assign:${LOGIN_PATH}`]);
    assert.equal(LOGIN_PATH, "/login");
  });

  it("a refused exit (403 for a staff role, 409 outside test mode) does not block logout", async () => {
    for (const status of [403, 409, 500]) {
      const { calls, deps } = recorder(async () => new Response(null, { status }));

      await runLogout(deps);

      assert.deepEqual(calls, ["clearDevCookies", "exit", "signOut", `assign:${LOGIN_PATH}`], `status ${status}`);
    }
  });

  it("a failing exit (network error, a throw) does not block logout", async () => {
    const { calls, deps } = recorder(async () => {
      throw new TypeError("Failed to fetch");
    });

    await runLogout(deps);

    assert.deepEqual(calls, ["clearDevCookies", "exit", "signOut", `assign:${LOGIN_PATH}`]);
  });

  it("an exit that never answers is abandoned after the timeout, and its request aborted", async () => {
    let aborted = false;
    const { calls, deps } = recorder(
      (signal) =>
        new Promise(() => {
          signal.addEventListener("abort", () => {
            aborted = true;
          });
        }),
      20,
    );

    await runLogout(deps);

    assert.deepEqual(calls, ["clearDevCookies", "exit", "signOut", `assign:${LOGIN_PATH}`]);
    assert.equal(aborted, true);
  });

  it("does not navigate when signing out itself fails (the session would still be there)", async () => {
    const { calls, deps } = recorder(async () => new Response(null, { status: 200 }));

    deps.signOut = async () => {
      calls.push("signOut");
      throw new Error("csrf");
    };

    await assert.rejects(runLogout(deps));
    assert.deepEqual(calls, ["clearDevCookies", "exit", "signOut"]);
  });
});
