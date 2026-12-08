import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_ACCENT,
  GOOGLE_ACTION,
  accentColor,
  outcomeCopy,
  progressPercent,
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

describe("rating page progress bar", () => {
  it("runs from 0 to 100 over the redirect time, and stops there", () => {
    assert.equal(progressPercent(0, 3500), 0);
    assert.equal(progressPercent(1750, 3500), 50);
    assert.equal(progressPercent(3499, 3500), 99);
    assert.equal(progressPercent(3500, 3500), 100);
    assert.equal(progressPercent(9000, 3500), 100);
    assert.equal(progressPercent(-5, 3500), 0);
  });

  it("moves in quarters for clients who ask for reduced motion", () => {
    assert.equal(progressPercent(800, 3500, true), 0);
    assert.equal(progressPercent(1750, 3500, true), 50);
    assert.equal(progressPercent(3400, 3500, true), 75);
    assert.equal(progressPercent(3500, 3500, true), 100);
  });
});

describe("rating page copy", () => {
  it("sends 4-5 stars on to Google with the client's thank-you", () => {
    const copy = outcomeCopy("GOOGLE");

    assert.equal(copy.title, "¡Nos alegra saber que has disfrutado de tu visita!");
    assert.equal(copy.redirecting, "Te llevamos a Google para dejar tu reseña…");
    assert.equal(copy.action, GOOGLE_ACTION);
  });

  it("sends 1-3 stars on to the clinic's form", () => {
    const copy = outcomeCopy("FORM");

    assert.equal(copy.title, "¡Gracias por tu valoración!");
    assert.equal(copy.redirecting, "Te llevamos a un breve formulario…");
    assert.equal(copy.action, "Ir al formulario");
  });

  it("only thanks the client when the clinic has no link to send them to", () => {
    const copy = outcomeCopy("NONE");

    assert.equal(copy.redirecting, null);
    assert.equal(copy.action, null);
  });
});

describe("rating page accent colour", () => {
  it("uses the clinic's pass colour when it stands out on the page", () => {
    assert.equal(accentColor("#1F2937"), "#1F2937");
    assert.equal(accentColor("#2a2e35"), "#2a2e35");
  });

  it("falls back to the page's own colour for a pale, missing or malformed one", () => {
    assert.equal(accentColor("#d8efe3"), DEFAULT_ACCENT);
    assert.equal(accentColor("#ffffff"), DEFAULT_ACCENT);
    assert.equal(accentColor(null), DEFAULT_ACCENT);
    assert.equal(accentColor("navy"), DEFAULT_ACCENT);
    assert.equal(accentColor("#12345"), DEFAULT_ACCENT);
  });
});
