import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sessionTemplateReads } from "./session-template-reads.ts";

/** Stands in for api-client's ApiError (that module cannot load under strip-only node:test). */
class ApiError extends Error {
  status: number;
  code?: string;
  detail?: string;

  constructor(message: string, status: number, code?: string, detail?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

/**
 * The dashboard's reads of the session clinic's own template, through the staff surface (the
 * staff key and the session's clinic headers), so a test-mode twin, which the backend hides from
 * keyless requests, reads its template like a real clinic does.
 */

const apiTemplate = {
  id: "tpl-1",
  programName: "Aurea PRUEBA",
  hexBackgroundColor: "#112233",
  pointsLabel: "Puntos",
  tierLabel: "Nivel",
  benefitsText: "b",
  infoText: "i",
  walletClasses: [{ provider: "GOOGLE", status: "SYNCED" }],
  clinic: { id: "twin-id", name: "Aurea" },
};

const recording = (response: () => Response) => {
  const calls: Array<{ path: string; init: { method: string; headers: Record<string, string> } }> = [];
  const reads = sessionTemplateReads({
    staffFetch: async (path, init) => {
      calls.push({ path, init });

      return response();
    },
    // Marks what went through the caller's normalizer (api-client's normalizeTemplate).
    normalize: (template: typeof apiTemplate) => ({ ...template, normalized: true }),
    apiError: (message, status, code, detail) => new ApiError(message, status, code, detail),
  });

  return { calls, reads };
};

describe("sessionTemplateReads.current", () => {
  it("reads /v1/templates/current for the given clinic, by query and x-clinic-id, and normalizes it", async () => {
    const { calls, reads } = recording(() => Response.json(apiTemplate));

    const template = await reads.current("twin-id");

    assert.deepEqual(calls, [
      {
        path: "/v1/templates/current?clinicId=twin-id",
        init: { method: "GET", headers: { "x-clinic-id": "twin-id" } },
      },
    ]);
    assert.deepEqual(template, { ...apiTemplate, normalized: true });
  });

  it("is null when the clinic has no template (null body) or the backend answers 404", async () => {
    assert.equal(await recording(() => Response.json(null)).reads.current("c"), null);
    assert.equal(
      await recording(() => Response.json({ code: "TEMPLATE_NOT_FOUND" }, { status: 404 })).reads.current("c"),
      null,
    );
  });

  it("throws ApiError with the backend's code and message on any other failure", async () => {
    const { reads } = recording(() =>
      Response.json({ code: "CLINIC_SCOPE_MISMATCH", message: "No" }, { status: 403 }),
    );

    await assert.rejects(reads.current("c"), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "CLINIC_SCOPE_MISMATCH");
      assert.equal(error.detail, "No");

      return true;
    });
  });

  it("encodes the clinic id", async () => {
    const { calls, reads } = recording(() => Response.json(null));

    await reads.current("a/b?c");

    assert.equal(calls[0].path, "/v1/templates/current?clinicId=a%2Fb%3Fc");
  });
});

describe("sessionTemplateReads.byId", () => {
  it("reads /v1/templates/:id with x-clinic-id and normalizes it", async () => {
    const { calls, reads } = recording(() => Response.json(apiTemplate));

    const template = await reads.byId("tpl/1", "twin-id");

    assert.deepEqual(calls, [
      { path: "/v1/templates/tpl%2F1", init: { method: "GET", headers: { "x-clinic-id": "twin-id" } } },
    ]);
    assert.deepEqual(template, { ...apiTemplate, normalized: true });
  });

  it("throws ApiError on 404, as the direct read did", async () => {
    const { reads } = recording(() => Response.json({ code: "TEMPLATE_NOT_FOUND" }, { status: 404 }));

    await assert.rejects(reads.byId("x", "c"), (error: unknown) => error instanceof ApiError && error.status === 404);
  });
});
