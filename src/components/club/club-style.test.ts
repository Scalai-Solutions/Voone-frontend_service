import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  badgeText,
  clubName,
  nextTierOf,
  numberLadder,
  recurringStep,
  referralHeading,
  styleOfTier,
  tierPosition,
  welcomeText,
} from "./club-style.ts";

const tiers = ["bronce", "plata", "oro"].map((key) => ({ key, label: key, benefits: [] }));

describe("club style", () => {
  it("knows the five tiers and falls back to bronze for an unknown one", () => {
    assert.equal(styleOfTier("diamante").light, true);
    assert.equal(styleOfTier("plata").light, false);
    assert.equal(styleOfTier("secreto"), styleOfTier("bronce"));
  });

  it("writes a tier's place as roman numerals", () => {
    assert.equal(tierPosition(0, 5), "I / V");
    assert.equal(tierPosition(4, 5), "V / V");
  });

  it("labels badges and says nothing without one", () => {
    assert.equal(badgeText("new"), "Nuevo");
    assert.equal(badgeText("up"), "Mejora");
    assert.equal(badgeText(undefined), "");
  });

  it("pluralises the referral heading", () => {
    assert.equal(referralHeading(1), "Con 1 recomendación");
    assert.equal(referralHeading(3), "Con 3 recomendaciones");
  });

  it("finds the next tier, and none after the last", () => {
    assert.equal(nextTierOf(tiers, "bronce")?.key, "plata");
    assert.equal(nextTierOf(tiers, "oro"), undefined);
    assert.equal(nextTierOf(tiers, "nope"), undefined);
  });

  it("numbers steps continuously across tiers and gives each its place in its own tier", () => {
    const step = (title: string) => ({ title, detail: "", label: "Regalo", mark: null });
    const numbered = numberLadder([
      { tierKey: "bronce", tierLabel: "Bronce", steps: [step("a"), step("b")] },
      { tierKey: "plata", tierLabel: "Plata", steps: [step("c")] },
    ]);

    assert.deepEqual(
      numbered.flatMap((g) => g.steps.map((s) => [s.number, s.position])),
      [
        ["01", "1 de 2"],
        ["02", "2 de 2"],
        ["03", "1 de 1"],
      ],
    );
  });

  it("calls the programme a club once, whatever the centre named it", () => {
    assert.equal(clubName("Privé"), "Club Privé");
    assert.equal(clubName(" Manzano "), "Club Manzano");
    assert.equal(clubName("Club Privé"), "Club Privé");
    assert.equal(clubName("club vip"), "club vip");
    assert.equal(clubName("Clubbing"), "Club Clubbing");
  });

  it("tells a referred client the head start in points, and says so plainly when there is none", () => {
    assert.equal(
      welcomeText(150),
      "Al registrarse con tu código, reciben 150 puntos de bienvenida. ¡Un paso más cerca de su primera recompensa!",
    );
    assert.equal(welcomeText(0), "Al registrarse con tu código, empiezan desde el primer día.");
  });

  it("makes the recurring reward one more step, numbered after the ladder", () => {
    const step = (title: string) => ({ title, detail: "", label: "Regalo", mark: null });
    const groups = numberLadder([
      { tierKey: "bronce", tierLabel: "Bronce", steps: [step("a"), step("b")] },
      { tierKey: "plata", tierLabel: "Plata", steps: [step("c")] },
    ]);

    assert.deepEqual(recurringStep(groups, { every: 360, name: "Masaje Facial" }), {
      number: "04",
      title: "Masaje Facial",
      detail: "Por cada 360 € que pagues.",
      label: "Se repite",
      mark: "360 €",
      position: "Recurrente",
    });
    assert.equal(recurringStep(groups, { every: 0, name: "Masaje Facial" }), null);
    assert.equal(recurringStep(groups, { every: 360, name: "" }), null);
  });
});
