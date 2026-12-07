import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { readActive, readProgress, writeActive, writeProgress } from "./tour-storage.ts";

class FakeStorage {
  private items = new Map<string, string>();
  getItem = (key: string) => this.items.get(key) ?? null;
  setItem = (key: string, value: string) => void this.items.set(key, value);
  removeItem = (key: string) => void this.items.delete(key);
  keys = () => [...this.items.keys()];
}

let local: FakeStorage;
let session: FakeStorage;
const globals = globalThis as unknown as { window?: unknown };
const REAL = { scope: "real-clinic", readsLegacy: true };
const TWIN = { scope: "twin-clinic", readsLegacy: false };
const LEGACY_KEY = "voone:tour:v1:user-1";

beforeEach(() => {
  local = new FakeStorage();
  session = new FakeStorage();
  globals.window = { localStorage: local, sessionStorage: session };
});

afterEach(() => {
  delete globals.window;
});

describe("tour progress is keyed by user and scope", () => {
  it("writes the scoped key and never the old one", () => {
    writeProgress("user-1", REAL, { completed: ["welcome"], offerDismissed: true });

    assert.deepEqual(local.keys(), ["voone:tour:v1:user-1:real-clinic"]);
  });

  it("real and test progress are separate for the same user", () => {
    writeProgress("user-1", REAL, { completed: ["welcome", "scan"], offerDismissed: true });

    assert.deepEqual(readProgress("user-1", TWIN), { completed: [], offerDismissed: false });

    writeProgress("user-1", TWIN, { completed: ["members"], offerDismissed: false });

    assert.deepEqual(readProgress("user-1", TWIN).completed, ["members"]);
    assert.deepEqual(readProgress("user-1", REAL).completed, ["welcome", "scan"]);
  });

  it("two users of the same clinic stay separate", () => {
    writeProgress("user-1", REAL, { completed: ["welcome"], offerDismissed: true });

    assert.deepEqual(readProgress("user-2", REAL), { completed: [], offerDismissed: false });
  });
});

describe("existing users keep the progress they saved before the scope existed", () => {
  const legacy = JSON.stringify({ completed: ["welcome", "home"], offerDismissed: true });

  it("the real scope reads the old user-only key when it has no scoped key yet", () => {
    local.setItem(LEGACY_KEY, legacy);

    assert.deepEqual(readProgress("user-1", REAL), { completed: ["welcome", "home"], offerDismissed: true });
  });

  it("the test scope never reads the old key", () => {
    local.setItem(LEGACY_KEY, legacy);

    assert.deepEqual(readProgress("user-1", TWIN), { completed: [], offerDismissed: false });
  });

  it("once the scoped key exists it wins, even if it is empty (a reset stays reset)", () => {
    local.setItem(LEGACY_KEY, legacy);
    writeProgress("user-1", REAL, { completed: [], offerDismissed: false });

    assert.deepEqual(readProgress("user-1", REAL), { completed: [], offerDismissed: false });
  });

  it("writing the real scope leaves the old key as it was", () => {
    local.setItem(LEGACY_KEY, legacy);
    writeProgress("user-1", REAL, { completed: ["welcome"], offerDismissed: true });

    assert.equal(local.getItem(LEGACY_KEY), legacy);
  });

  it("an unreadable scoped key falls back to the old one rather than to nothing", () => {
    local.setItem(LEGACY_KEY, legacy);
    local.setItem("voone:tour:v1:user-1:real-clinic", "{not json");

    assert.deepEqual(readProgress("user-1", REAL).completed, ["welcome", "home"]);
  });
});

describe("the chapter in progress is per tab and per scope", () => {
  it("is not shared between the real and the test clinic", () => {
    const now = 1_000_000;

    writeActive("user-1", REAL, { chapterId: "scan", stepIndex: 2, savedAt: now });

    assert.deepEqual(readActive("user-1", REAL, now), { chapterId: "scan", stepIndex: 2, savedAt: now });
    assert.equal(readActive("user-1", TWIN, now), null);
  });

  it("clears with null", () => {
    writeActive("user-1", REAL, { chapterId: "scan", stepIndex: 0, savedAt: 5 });
    writeActive("user-1", REAL, null);

    assert.equal(readActive("user-1", REAL, 6), null);
  });
});
