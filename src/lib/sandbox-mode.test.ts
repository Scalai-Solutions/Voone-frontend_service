import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MODE_HEADER,
  MODE_NOTICE,
  MODE_LOOP_ERROR,
  MODE_LOOP_ERROR_KEY,
  MODE_LOOP_EVENT,
  MODE_NOTICE_KEY,
  createModeLatch,
  handleModeChanged,
  isGuardedUrl,
  modeMismatch,
  modeRefusal,
  readModeLoopError,
  readModeNotice,
  sessionMode,
  shouldGoHome,
  withModeHeader,
  type ModeStorage,
} from "./sandbox-mode.ts";

const ORIGIN = "https://app.voone.ai";
const real = { sandbox: false };
const realNoFlag = {};
const sandbox = { sandbox: true };

type Call = { input: RequestInfo | URL; init: RequestInit | undefined };

const recordingFetch = (response: () => Response = () => new Response("{}", { status: 200 })) => {
  const calls: Call[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ input, init });

    return response();
  }) as typeof fetch;

  return { calls, impl };
};

/** The header value the wrapped call carries, however the caller shaped its headers. */
const sentMode = (call: Call): string | null => {
  if (call.init?.headers !== undefined) return new Headers(call.init.headers).get(MODE_HEADER);
  if (call.input instanceof Request) return call.input.headers.get(MODE_HEADER);

  return null;
};

const memoryStorage = (): ModeStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();

  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
};

describe("sessionMode", () => {
  it("is sandbox only for a sandbox session", () => {
    assert.equal(sessionMode(sandbox), "sandbox");
    assert.equal(sessionMode(real), "real");
    assert.equal(sessionMode(realNoFlag), "real");
  });
});

describe("modeMismatch truth table", () => {
  const cases: Array<[string | null | undefined, { sandbox?: boolean } | null, null | "mismatch" | "invalid"]> = [
    // absent header: allowed for every session (older clients, server-to-server)
    [null, real, null],
    [undefined, real, null],
    [null, realNoFlag, null],
    [null, sandbox, null],
    [undefined, sandbox, null],
    // matching header
    ["real", real, null],
    ["real", realNoFlag, null],
    ["sandbox", sandbox, null],
    // the stale-tab cases
    ["sandbox", real, "mismatch"],
    ["sandbox", realNoFlag, "mismatch"],
    ["real", sandbox, "mismatch"],
    // anything else is refused, never guessed at
    ["garbage", real, "invalid"],
    ["garbage", sandbox, "invalid"],
    ["", real, "invalid"],
    ["", sandbox, "invalid"],
    ["Sandbox", sandbox, "invalid"],
    [" real", real, "invalid"],
    ["1", sandbox, "invalid"],
    // no session: the guard's own 403 decides; only a malformed header is refused here
    ["real", null, null],
    ["sandbox", null, null],
    [null, null, null],
    ["garbage", null, "invalid"],
  ];

  for (const [header, session, expected] of cases) {
    it(`${JSON.stringify(header)} x ${JSON.stringify(session)} -> ${expected}`, () => {
      assert.equal(modeMismatch(header, session), expected);
    });
  }
});

describe("modeRefusal (the guard's decision)", () => {
  it("is null when the header is absent or matches", () => {
    assert.equal(modeRefusal(null, sandbox), null);
    assert.equal(modeRefusal("real", real), null);
    assert.equal(modeRefusal("sandbox", sandbox), null);
  });

  it("answers 409 SANDBOX_MODE_CHANGED on a mismatch, both ways", async () => {
    for (const [header, session] of [
      ["sandbox", real],
      ["real", sandbox],
    ] as const) {
      const response = modeRefusal(header, session);

      assert.ok(response);
      assert.equal(response.status, 409);
      assert.deepEqual(await response.json(), {
        code: "SANDBOX_MODE_CHANGED",
        message: "Ha cambiado el modo prueba. Recarga la página.",
      });
    }
  });

  it("answers 400 INVALID_MODE on an unknown value", async () => {
    const response = modeRefusal("prueba", real);

    assert.ok(response);
    assert.equal(response.status, 400);
    assert.equal(((await response.json()) as { code: string }).code, "INVALID_MODE");
  });
});

describe("isGuardedUrl", () => {
  it("matches same-origin /api/staff and /api/admin paths", () => {
    assert.equal(isGuardedUrl("/api/staff/members", ORIGIN), true);
    assert.equal(isGuardedUrl("/api/staff", ORIGIN), true);
    assert.equal(isGuardedUrl("/api/admin/clinics?q=a", ORIGIN), true);
    assert.equal(isGuardedUrl(`${ORIGIN}/api/staff/password`, ORIGIN), true);
  });

  it("leaves everything else alone", () => {
    assert.equal(isGuardedUrl("/api/staffx/members", ORIGIN), false);
    assert.equal(isGuardedUrl("/api/auth/session", ORIGIN), false);
    assert.equal(isGuardedUrl("/dashboard", ORIGIN), false);
    assert.equal(isGuardedUrl("https://api.voone.ai/api/staff/members", ORIGIN), false);
    assert.equal(isGuardedUrl("http://app.voone.ai/api/staff/members", ORIGIN), false);
    assert.equal(isGuardedUrl("https://api.voone.ai/v1/templates/current", ORIGIN), false);
  });
});

describe("withModeHeader: request shapes", () => {
  it("adds the header to a relative same-origin URL", async () => {
    const { calls, impl } = recordingFetch();

    await withModeHeader(impl, "sandbox", { origin: ORIGIN })("/api/staff/members");

    assert.equal(sentMode(calls[0]), "sandbox");
  });

  it("adds the header to an absolute same-origin URL and to a URL object", async () => {
    const { calls, impl } = recordingFetch();
    const wrapped = withModeHeader(impl, "real", { origin: ORIGIN });

    await wrapped(`${ORIGIN}/api/admin/clinics`);
    await wrapped(new URL(`${ORIGIN}/api/staff/clinic`));

    assert.equal(sentMode(calls[0]), "real");
    assert.equal(sentMode(calls[1]), "real");
  });

  it("passes a cross-origin request through with the identical arguments", async () => {
    const { calls, impl } = recordingFetch();
    const init = { method: "GET", headers: { a: "b" } };

    await withModeHeader(impl, "sandbox", { origin: ORIGIN })("https://api.voone.ai/api/staff/members", init);

    assert.equal(calls[0].input, "https://api.voone.ai/api/staff/members");
    assert.equal(calls[0].init, init);
    assert.equal(sentMode(calls[0]), null);
  });

  it("passes a same-origin path outside /api/staff and /api/admin through untouched", async () => {
    const { calls, impl } = recordingFetch();

    await withModeHeader(impl, "sandbox", { origin: ORIGIN })("/api/auth/session");

    assert.equal(calls[0].input, "/api/auth/session");
    assert.equal(calls[0].init, undefined);
  });

  it("adds the header to a Request object and keeps its own headers and body", async () => {
    const { calls, impl } = recordingFetch();
    const request = new Request(`${ORIGIN}/api/staff/members`, {
      method: "POST",
      headers: { "Idempotency-Key": "k1" },
      body: "{\"a\":1}",
    });

    await withModeHeader(impl, "sandbox", { origin: ORIGIN })(request);

    assert.equal(sentMode(calls[0]), "sandbox");
    assert.equal(new Headers(calls[0].init?.headers).get("idempotency-key"), "k1");
    assert.equal(calls[0].input, request);
    assert.equal(await (calls[0].input as Request).text(), "{\"a\":1}");
    assert.equal(request.headers.get(MODE_HEADER), null, "the caller's Request is not mutated");
  });

  it("leaves a cross-origin Request object untouched", async () => {
    const { calls, impl } = recordingFetch();
    const request = new Request("https://api.voone.ai/api/staff/members");

    await withModeHeader(impl, "sandbox", { origin: ORIGIN })(request);

    assert.equal(calls[0].input, request);
    assert.equal(calls[0].init, undefined);
  });

  it("handles a plain-object headers init without mutating it", async () => {
    const { calls, impl } = recordingFetch();
    const headers = { "Content-Type": "application/json" };

    await withModeHeader(impl, "real", { origin: ORIGIN })("/api/staff/members", { method: "POST", headers });

    assert.equal(sentMode(calls[0]), "real");
    assert.equal(new Headers(calls[0].init?.headers).get("content-type"), "application/json");
    assert.equal(calls[0].init?.method, "POST");
    assert.deepEqual(headers, { "Content-Type": "application/json" });
  });

  it("handles a Headers instance without mutating it", async () => {
    const { calls, impl } = recordingFetch();
    const headers = new Headers({ "x-a": "1" });

    await withModeHeader(impl, "sandbox", { origin: ORIGIN })("/api/staff/members", { headers });

    assert.equal(sentMode(calls[0]), "sandbox");
    assert.equal(new Headers(calls[0].init?.headers).get("x-a"), "1");
    assert.equal(headers.get(MODE_HEADER), null);
  });

  it("handles a header tuple array without mutating it", async () => {
    const { calls, impl } = recordingFetch();
    const headers: [string, string][] = [["x-a", "1"]];

    await withModeHeader(impl, "sandbox", { origin: ORIGIN })("/api/admin/clinics", { headers });

    assert.equal(sentMode(calls[0]), "sandbox");
    assert.equal(new Headers(calls[0].init?.headers).get("x-a"), "1");
    assert.deepEqual(headers, [["x-a", "1"]]);
  });

  it("never overwrites a header the caller set, in any shape or case", async () => {
    const { calls, impl } = recordingFetch();
    const wrapped = withModeHeader(impl, "sandbox", { origin: ORIGIN });

    await wrapped("/api/staff/a", { headers: { "X-Voone-Mode": "real" } });
    await wrapped("/api/staff/b", { headers: new Headers({ [MODE_HEADER]: "real" }) });
    await wrapped("/api/staff/c", { headers: [[MODE_HEADER, "real"]] });
    await wrapped(new Request(`${ORIGIN}/api/staff/d`, { headers: { [MODE_HEADER]: "real" } }));

    assert.deepEqual(calls.map(sentMode), ["real", "real", "real", "real"]);
  });

  it("init headers win over a Request's own, as fetch itself does", async () => {
    const { calls, impl } = recordingFetch();
    const request = new Request(`${ORIGIN}/api/staff/a`, { headers: { "x-from-request": "1" } });

    await withModeHeader(impl, "real", { origin: ORIGIN })(request, { headers: { "x-from-init": "1" } });

    const sent = new Headers(calls[0].init?.headers);

    assert.equal(sent.get("x-from-init"), "1");
    assert.equal(sent.get(MODE_HEADER), "real");
  });
});

describe("createModeLatch: the echoed mode is the mode at mount, full stop", () => {
  it("keeps the first mode it is offered, whatever the prop becomes", () => {
    const latch = createModeLatch();

    assert.equal(latch("sandbox"), "sandbox");
    assert.equal(latch("real"), "sandbox", "a re-render into real mode does not change the echo");
    assert.equal(latch("real"), "sandbox");

    const other = createModeLatch();

    assert.equal(other("real"), "real");
    assert.equal(other("sandbox"), "real", "nor does a re-render into test mode");
  });

  it("a guard latched at mount gets one refusal after the server flips, and asks for the reload", async () => {
    // The server as the guards see it: a refresh flipped the session to real mode.
    let sessionModeNow: "real" | "sandbox" = "sandbox";
    const serverFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const refusal = modeRefusal(new Headers(init?.headers).get(MODE_HEADER), { sandbox: sessionModeNow === "sandbox" });

      return refusal ?? new Response("{}", { status: 200 });
    }) as typeof fetch;
    const latch = createModeLatch();
    let fired = 0;
    const wrapped = withModeHeader(serverFetch, latch("sandbox"), { origin: ORIGIN, onModeChanged: () => void fired++ });

    assert.equal((await wrapped("/api/staff/members", { method: "POST" })).status, 200);

    sessionModeNow = "real";
    latch("real"); // the layout re-rendered with the new prop: ignored

    const response = await wrapped("/api/staff/members", { method: "POST" });

    assert.equal(response.status, 409);
    assert.equal(fired, 1);
  });
});

describe("withModeHeader: a 409 SANDBOX_MODE_CHANGED", () => {
  const changed = () =>
    Response.json(
      { code: "SANDBOX_MODE_CHANGED", message: "Ha cambiado el modo prueba. Recarga la página." },
      { status: 409 },
    );

  it("calls onModeChanged and still returns the response with its body readable", async () => {
    const { impl } = recordingFetch(changed);
    let fired = 0;
    const wrapped = withModeHeader(impl, "sandbox", { origin: ORIGIN, onModeChanged: () => void fired++ });

    const response = await wrapped("/api/staff/members", { method: "POST" });

    assert.equal(fired, 1);
    assert.equal(response.status, 409);
    assert.equal(((await response.json()) as { code: string }).code, "SANDBOX_MODE_CHANGED");
  });

  it("fires once for many parallel refusals, so the page reloads once", async () => {
    const { impl } = recordingFetch(changed);
    let fired = 0;
    const wrapped = withModeHeader(impl, "sandbox", { origin: ORIGIN, onModeChanged: () => void fired++ });

    await Promise.all([wrapped("/api/staff/a"), wrapped("/api/staff/b"), wrapped("/api/admin/c")]);

    assert.equal(fired, 1);
  });

  it("ignores other 409s (NO_CLINIC, ALREADY_IN_SANDBOX), non-JSON 409s and other statuses", async () => {
    let fired = 0;
    const onModeChanged = () => void fired++;

    for (const response of [
      () => Response.json({ code: "NO_CLINIC" }, { status: 409 }),
      () => Response.json({ code: "ALREADY_IN_SANDBOX" }, { status: 409 }),
      () => new Response("conflict", { status: 409 }),
      () => Response.json({ code: "SANDBOX_MODE_CHANGED" }, { status: 400 }),
    ]) {
      const { impl } = recordingFetch(response);

      await withModeHeader(impl, "real", { origin: ORIGIN, onModeChanged })("/api/staff/a");
    }

    assert.equal(fired, 0);
  });

  it("ignores a 409 SANDBOX_MODE_CHANGED from a request it does not guard", async () => {
    const { impl } = recordingFetch(changed);
    let fired = 0;

    await withModeHeader(impl, "real", { origin: ORIGIN, onModeChanged: () => void fired++ })(
      "https://elsewhere.example/api/staff/a",
    );

    assert.equal(fired, 0);
  });
});

describe("handleModeChanged / readModeNotice", () => {
  it("stores the one-time notice and reloads", () => {
    const storage = memoryStorage();
    let reloads = 0;

    handleModeChanged({ reload: () => void reloads++, storage });

    assert.equal(reloads, 1);
    assert.equal(storage.data.get(MODE_NOTICE_KEY), MODE_NOTICE);
    assert.equal(MODE_NOTICE, "El modo prueba ha cambiado; hemos recargado la página.");
  });

  it("still reloads when storage is missing or throws", () => {
    let reloads = 0;
    const throwing: ModeStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };

    handleModeChanged({ reload: () => void reloads++, storage: null });
    handleModeChanged({ reload: () => void reloads++, storage: throwing });

    assert.equal(reloads, 2);
    assert.equal(readModeNotice(throwing), null);
    assert.equal(readModeNotice(null), null);
  });

  it("reads the notice once", () => {
    const storage = memoryStorage();

    handleModeChanged({ reload: () => {}, storage });

    assert.equal(readModeNotice(storage), MODE_NOTICE);
    assert.equal(readModeNotice(storage), null);
  });
});

describe("handleModeChanged: the loop breaker", () => {
  it("reloads once per chain: a second refusal soon after the reload keeps the notice and does not reload", () => {
    const storage = memoryStorage();
    let reloads = 0;
    const reload = () => void reloads++;

    assert.equal(handleModeChanged({ reload, storage, now: 1_000 }), "reloaded");
    // The reloaded page's banner shows (and removes) the notice, then the new page is refused again.
    assert.equal(readModeNotice(storage), MODE_NOTICE);
    assert.equal(handleModeChanged({ reload, storage, now: 6_000 }), "loop");

    assert.equal(reloads, 1);
    assert.equal(storage.data.get(MODE_NOTICE_KEY), MODE_NOTICE, "the notice is kept");
    assert.equal(storage.data.get(MODE_LOOP_ERROR_KEY), MODE_LOOP_ERROR);
    assert.equal(readModeLoopError(storage), MODE_LOOP_ERROR);
    assert.equal(readModeLoopError(storage), null, "the error is read once");
  });

  it("treats a refusal long after the last reload as a new chain", () => {
    const storage = memoryStorage();
    let reloads = 0;

    handleModeChanged({ reload: () => void reloads++, storage, now: 1_000 });
    readModeNotice(storage);
    assert.equal(handleModeChanged({ reload: () => void reloads++, storage, now: 1_000 + 60_000 }), "reloaded");

    assert.equal(reloads, 2);
    assert.equal(readModeLoopError(storage), null);
  });

  it("detects the loop even when the banner never read the notice", () => {
    const storage = memoryStorage();
    let reloads = 0;

    handleModeChanged({ reload: () => void reloads++, storage, now: 1_000 });
    handleModeChanged({ reload: () => void reloads++, storage, now: 2_000 });

    assert.equal(reloads, 1);
    assert.equal(readModeLoopError(storage), MODE_LOOP_ERROR);
  });

  it("without usable storage it cannot remember, so it reloads (the server keeps refusing writes)", () => {
    let reloads = 0;

    handleModeChanged({ reload: () => void reloads++, storage: null, now: 1 });
    handleModeChanged({ reload: () => void reloads++, storage: null, now: 2 });

    assert.equal(reloads, 2);
    assert.equal(readModeLoopError(null), null);
  });
});

describe("shouldGoHome: a mode change must not land on an id of the other mode", () => {
  const UUID = "0b8f6f0e-5c1d-4a52-9d7e-3f2a1c9e8b7d";

  it("goes home when a path segment is a UUID", () => {
    assert.equal(shouldGoHome(`/dashboard/templates/${UUID}`), true);
    assert.equal(shouldGoHome(`/dashboard/members/${UUID.toUpperCase()}`), true);
    assert.equal(shouldGoHome(`/dashboard/requests/${UUID}/`), true);
    assert.equal(shouldGoHome(`/dashboard/members/${UUID}/edit`), true);
  });

  it("reloads in place when there is no id in the path", () => {
    assert.equal(shouldGoHome("/dashboard"), false);
    assert.equal(shouldGoHome("/dashboard/members"), false);
    assert.equal(shouldGoHome("/dashboard/members/new"), false);
    assert.equal(shouldGoHome("/dashboard/settings"), false);
    assert.equal(shouldGoHome("/"), false);
    assert.equal(shouldGoHome(""), false);
  });

  it("only a whole segment counts: a UUID-looking part inside a longer segment, or too short or long, does not", () => {
    assert.equal(shouldGoHome(`/dashboard/x${UUID}`), false);
    assert.equal(shouldGoHome(`/dashboard/${UUID}x`), false);
    assert.equal(shouldGoHome("/dashboard/0b8f6f0e-5c1d-4a52-9d7e"), false);
    assert.equal(shouldGoHome("/dashboard/templates/new"), false);
  });

  it("ignores a query string or hash handed in with the path", () => {
    assert.equal(shouldGoHome(`/dashboard/templates?tab=${UUID}`), false);
    assert.equal(shouldGoHome(`/dashboard/templates/${UUID}?tab=a`), true);
    assert.equal(shouldGoHome(`/dashboard/templates/${UUID}#x`), true);
  });
});

describe("MODE_LOOP_EVENT", () => {
  it("is a namespaced DOM event name", () => {
    assert.equal(MODE_LOOP_EVENT, "voone:sandbox-mode-loop");
  });
});
