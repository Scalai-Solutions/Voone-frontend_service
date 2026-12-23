import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  allowedVariables,
  offersRatingPage,
  originalCopy,
  parseEveryVisits,
  ratingPageDraftFrom,
  ratingPagePatch,
  ratingPageProblem,
  ratingPageOn,
  usesFeedbackLink,
  type RatingPageDraft,
} from "./rating-page.ts";

const PAGE_BODY = "¡Hola {first_name}! Valora tu visita {feedback_link}";
const DEFAULT_BODY = "¡Hola {first_name}! Déjanos una reseña {google_maps_link}";
const entry = {
  variables: ["first_name", "clinic_name", "google_maps_link"],
  defaults: {
    enabled: false,
    header: "¿Qué tal tu experiencia en {clinic_name}? ⭐",
    body: DEFAULT_BODY,
    notify: true,
  },
  ratingPage: {
    body: PAGE_BODY,
    variables: ["feedback_link"],
    everyVisits: { label: "Enviar cada", unit: "visitas", min: 1, max: 20, default: 3 },
  },
};
const off = { ratingPageEnabled: false, ratingEveryVisits: 3 };
const on = { ratingPageEnabled: true, ratingEveryVisits: 3 };
const draft = (overrides: Partial<RatingPageDraft> = {}): RatingPageDraft => ({
  enabled: false,
  everyVisits: "3",
  ...overrides,
});

describe("rating page on the settings card", () => {
  it("is offered only when both the catalog and the settings have it", () => {
    assert.equal(offersRatingPage(entry, off), true);
    assert.equal(offersRatingPage(entry, {}), false);
    assert.equal(offersRatingPage({ ratingPage: undefined }, off), false);
    assert.equal(ratingPageOn(entry, on), true);
    assert.equal(ratingPageOn(entry, off), false);
  });

  it("lets the copy use {feedback_link} only while the page is on", () => {
    assert.deepEqual(allowedVariables(entry, off), entry.variables);
    assert.deepEqual(allowedVariables(entry, on), [...entry.variables, "feedback_link"]);
    assert.deepEqual(allowedVariables(entry, {}), entry.variables);
  });

  it("restores the page's message while it is on, the original otherwise", () => {
    assert.equal(originalCopy(entry, true).body, PAGE_BODY);
    assert.equal(originalCopy(entry, false).body, DEFAULT_BODY);
    assert.equal(originalCopy(entry, true).header, entry.defaults.header);
  });

  it("starts from the saved values, or the catalog default", () => {
    assert.deepEqual(ratingPageDraftFrom(entry, on), {
      enabled: true,
      everyVisits: "3",
    });
    assert.equal(ratingPageDraftFrom(entry, {}).everyVisits, "3");
  });

  it("reads a whole number of visits inside the range only", () => {
    assert.equal(parseEveryVisits("4", { min: 1, max: 20 }), 4);
    assert.equal(parseEveryVisits(" 20 ", { min: 1, max: 20 }), 20);
    assert.equal(parseEveryVisits("0", { min: 1, max: 20 }), null);
    assert.equal(parseEveryVisits("21", { min: 1, max: 20 }), null);
    assert.equal(parseEveryVisits("2.5", { min: 1, max: 20 }), null);
    assert.equal(parseEveryVisits("", { min: 1, max: 20 }), null);
  });

  it("finds {feedback_link} in the copy", () => {
    assert.equal(usesFeedbackLink(PAGE_BODY), true);
    assert.equal(usesFeedbackLink(DEFAULT_BODY), false);
  });
});

describe("saving the rating page", () => {
  it("switches on with no form link: 1-4 stars now comment in Voone", () => {
    assert.equal(ratingPageProblem(entry, draft({ enabled: true })), null);
  });

  it("refuses a visit count outside the range", () => {
    assert.match(
      ratingPageProblem(entry, draft({ enabled: true, everyVisits: "0" })) ?? "",
      /entre 1 y 20/,
    );
  });

  it("can always be switched off, whatever the hidden fields hold", () => {
    const hidden = draft({ enabled: false, everyVisits: "0" });

    assert.equal(ratingPageProblem(entry, hidden), null);
    assert.deepEqual(ratingPagePatch(entry, on, entry.defaults, hidden), {
      ratingPageEnabled: false,
    });
  });

  it("switches on with the page's message in one save", () => {
    assert.deepEqual(
      ratingPagePatch(entry, off, entry.defaults, draft({ enabled: true })),
      {
        ratingPageEnabled: true,
        automations: { REVIEW_REQUEST: { body: PAGE_BODY } },
      },
    );
  });

  it("keeps a message that already carries the link when switching on", () => {
    const own = { header: entry.defaults.header, body: "Mi texto {feedback_link}" };

    assert.deepEqual(
      ratingPagePatch(entry, off, own, draft({ enabled: true })),
      { ratingPageEnabled: true },
    );
  });

  it("puts the original Google message back when switching off", () => {
    const current = { header: "Valora {feedback_link}", body: PAGE_BODY };

    assert.deepEqual(
      ratingPagePatch(entry, on, current, draft({ enabled: false })),
      {
        ratingPageEnabled: false,
        automations: {
          REVIEW_REQUEST: { body: DEFAULT_BODY, header: entry.defaults.header },
        },
      },
    );
  });

  it("sends only what changed while the page stays on", () => {
    assert.deepEqual(
      ratingPagePatch(entry, on, { ...entry.defaults, body: PAGE_BODY }, draft({
        enabled: true,
        everyVisits: "5",
      })),
      { ratingEveryVisits: 5 },
    );
  });

  it("sends nothing when nothing changed", () => {
    assert.equal(
      ratingPagePatch(entry, on, { ...entry.defaults, body: PAGE_BODY }, draft({
        enabled: true,
      })),
      null,
    );
    assert.equal(ratingPagePatch(entry, off, entry.defaults, draft()), null);
  });

  it("leaves the hidden fields as saved while the page stays off", () => {
    assert.equal(
      ratingPagePatch(entry, off, entry.defaults, draft({ everyVisits: "7" })),
      null,
    );
  });
});
