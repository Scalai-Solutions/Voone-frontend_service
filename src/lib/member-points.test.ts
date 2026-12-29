import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { creditMemberPoints } from "./member-points.ts";

type Call = { path: string; init: RequestInit };

const passthrough = async (response: Response) => response;

const json = (body: unknown, status = 200) => Response.json(body, { status });

const run = (
  responses: Response[],
  input: Record<string, unknown> | null = { points: 10, label: "Visita", idempotencyKey: "key-12345678" },
) => {
  const calls: Call[] = [];
  const staffFetch = async (path: string, init: RequestInit = {}) => {
    calls.push({ path, init });

    return responses[calls.length - 1] ?? json({ code: "UNEXPECTED" }, 500);
  };

  return {
    calls,
    result: creditMemberPoints({
      memberId: "m 1",
      clinicSlug: "clinica-sol",
      input,
      staffFetch,
      forwardResponse: passthrough,
    }),
  };
};

describe("creditMemberPoints", () => {
  it("looks the member up by id, not in the clinic's member list", async () => {
    const member = { id: "m 1", name: "Ana", points: 10 };
    const { calls, result } = run([json({ ok: true }), json(member)]);
    const response = await result;

    assert.equal(calls.length, 2);
    assert.equal(calls[0].path, "/v1/members/m%201/points/credit");
    assert.equal(calls[1].path, "/v1/clinics/clinica-sol/members/m%201");
    assert.equal(calls[1].init.method, "GET");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), member);
  });

  it("answers the backend's 404 when the member is not this clinic's", async () => {
    const { result } = run([json({ ok: true }), json({ code: "NOT_FOUND" }, 404)]);
    const response = await result;

    assert.equal(response.status, 404);
  });

  it("does not look the member up when the credit fails", async () => {
    const { calls, result } = run([json({ code: "INVALID" }, 422)]);
    const response = await result;

    assert.equal(calls.length, 1);
    assert.equal(response.status, 422);
  });

  it("refuses a missing or short idempotency key before calling the backend", async () => {
    const { calls, result } = run([], { points: 10, idempotencyKey: "short" });
    const response = await result;

    assert.equal(calls.length, 0);
    assert.equal(response.status, 400);
  });

  it("sends the credit fields the backend reads", async () => {
    const { calls, result } = run(
      [json({ ok: true }), json({ id: "m 1" })],
      { points: 5, label: "Bono", referralCode: "REF1", idempotencyKey: "key-12345678", isTest: true },
    );

    await result;

    assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
      points: 5,
      reason: "Bono",
      sourceRef: "REF1",
      idempotencyKey: "key-12345678",
    });
  });
});
