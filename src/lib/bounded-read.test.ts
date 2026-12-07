import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readWithTimeout } from "./bounded-read.ts";

const json = async (response: Response) => (await response.json()) as { ok: boolean };

describe("readWithTimeout", () => {
  it("passes a normal answer through", async () => {
    const result = await readWithTimeout(async () => Response.json({ ok: true }), json, 1000);

    assert.deepEqual(result, { ok: true });
  });

  it("is null for a non-OK answer, exactly as before", async () => {
    let parsed = false;
    const result = await readWithTimeout(
      async () => Response.json({ ok: true }, { status: 503 }),
      async (response) => {
        parsed = true;

        return json(response);
      },
      1000,
    );

    assert.equal(result, null);
    assert.equal(parsed, false);
  });

  it("is null when the request throws", async () => {
    const result = await readWithTimeout(async () => Promise.reject(new Error("down")), json, 1000);

    assert.equal(result, null);
  });

  it("is null when the body is not what parse expects", async () => {
    const result = await readWithTimeout(async () => new Response("not json"), json, 1000);

    assert.equal(result, null);
  });

  it("is null after the timeout when the request never resolves, and aborts it", async () => {
    let seen: AbortSignal | undefined;
    const started = Date.now();
    const result = await readWithTimeout(
      (signal) => {
        seen = signal;

        return new Promise<Response>(() => undefined);
      },
      json,
      50,
    );

    assert.equal(result, null);
    assert.ok(Date.now() - started < 1000, "returned long after the timeout");
    assert.equal(seen?.aborted, true);
  });

  it("is null when the request rejects on abort (a fetch that honours the signal)", async () => {
    const result = await readWithTimeout(
      (signal) =>
        new Promise<Response>((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        }),
      json,
      50,
    );

    assert.equal(result, null);
  });

  it("is null when the headers arrive but the body never does", async () => {
    const result = await readWithTimeout(
      async () => Response.json({ ok: true }),
      () => new Promise<never>(() => undefined),
      50,
    );

    assert.equal(result, null);
  });

  it("does not leave a timer running after a fast answer", async () => {
    // A leaked 10 s timer would keep the test process alive; the run finishing is the check.
    assert.deepEqual(await readWithTimeout(async () => Response.json({ ok: true }), json, 10_000), { ok: true });
  });
});
