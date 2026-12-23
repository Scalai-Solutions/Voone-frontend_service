import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  GOOGLE_ACTION,
  resultCopy,
  resultKind,
  starAt,
  starForKey,
  starLabel,
} from "./rating-flow.ts";

describe("rating page stars", () => {
  it("picks the star under the finger across a row of five", () => {
    // A row 200px wide starting at x=100: each star is 40px.
    assert.equal(starAt(101, 100, 200), 1);
    assert.equal(starAt(140, 100, 200), 1);
    assert.equal(starAt(141, 100, 200), 2);
    assert.equal(starAt(250, 100, 200), 4);
    assert.equal(starAt(300, 100, 200), 5);
  });

  it("keeps a drag past either end on the first or last star", () => {
    assert.equal(starAt(20, 100, 200), 1);
    assert.equal(starAt(100, 100, 200), 1);
    assert.equal(starAt(480, 100, 200), 5);
  });

  it("answers the first star for a row that has no width yet", () => {
    assert.equal(starAt(150, 100, 0), 1);
  });

  it("moves one star per arrow key, within 1 to 5", () => {
    assert.equal(starForKey("ArrowRight", 0), 1);
    assert.equal(starForKey("ArrowRight", 3), 4);
    assert.equal(starForKey("ArrowUp", 5), 5);
    assert.equal(starForKey("ArrowLeft", 3), 2);
    assert.equal(starForKey("ArrowDown", 1), 1);
    assert.equal(starForKey("ArrowLeft", 0), 1);
    assert.equal(starForKey("Home", 4), 1);
    assert.equal(starForKey("End", 2), 5);
    assert.equal(starForKey("Enter", 2), null);
  });

  it("names the stars in Spanish, singular and plural", () => {
    assert.equal(starLabel(1), "1 estrella");
    assert.equal(starLabel(4), "4 estrellas");
  });
});

describe("rating page result", () => {
  const GOOGLE = "https://g.page/r/abc/review";

  it("asks 1 to 4 stars for a comment", () => {
    for (const rating of [1, 2, 3, 4]) {
      assert.equal(
        resultKind({ rating, destination: "NONE", url: null, asksComment: true }),
        "COMMENT",
      );
    }
  });

  it("asks 5 stars for a Google review, by a button", () => {
    assert.equal(
      resultKind({ rating: 5, destination: "GOOGLE", url: GOOGLE, asksComment: false }),
      "GOOGLE",
    );
    assert.equal(resultCopy("GOOGLE").title, "¡Nos alegra saber que has disfrutado de tu visita!");
    assert.equal(GOOGLE_ACTION, "Dejar reseña en Google");
  });

  it("only thanks 5 stars when the clinic has no Google link", () => {
    assert.equal(
      resultKind({ rating: 5, destination: "NONE", url: null, asksComment: false }),
      "THANKS",
    );
  });

  it("decides by the stars when an older backend does not say", () => {
    assert.equal(resultKind({ rating: 4, destination: "GOOGLE", url: GOOGLE }), "COMMENT");
    assert.equal(resultKind({ rating: 5, destination: "GOOGLE", url: GOOGLE }), "GOOGLE");
  });
});
