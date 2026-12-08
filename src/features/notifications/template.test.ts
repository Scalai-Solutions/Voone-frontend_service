import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  missingClinicValue,
  renderPreview,
  sampleValues,
  unknownVariables,
} from "./template.ts";

const clinic = { googleReviewUrl: null };

describe("notification templates", () => {
  it("fills the preview with sample values and the centre's real name", () => {
    const values = sampleValues("Clínica Sol", clinic);

    assert.equal(
      renderPreview(
        "Hola {first_name}, gracias por venir a {clinic_name}",
        values,
      ),
      "Hola Lucía, gracias por venir a Clínica Sol",
    );
  });

  it("previews the real review link once the centre has set it", () => {
    const values = sampleValues("Sol", { googleReviewUrl: "https://g.page/r/abc" });

    assert.equal(
      renderPreview("{google_maps_link}", values),
      "https://g.page/r/abc",
    );
  });

  it("previews the programme-driven rewards with an example, never a typed value", () => {
    const values = sampleValues("Sol", clinic);

    assert.equal(
      renderPreview("{referral_reward} / {birthday_gift}", values),
      "una limpieza facial / un tratamiento de cortesía",
    );
  });

  it("previews the rating page link with an example of a client's own link", () => {
    const values = sampleValues("Sol", clinic);

    assert.match(renderPreview("{feedback_link}", values), /^https:\/\/\S+\/opina\/\S+$/);
  });

  it("flags variables the event does not offer", () => {
    assert.deepEqual(
      unknownVariables("{first_name} {nope} {nope}", ["first_name"]),
      ["nope"],
    );
  });

  it("knows when an event is waiting for a centre value", () => {
    const review = { requires: "googleReviewUrl" } as never;

    assert.equal(missingClinicValue(review, clinic), true);
    assert.equal(
      missingClinicValue(review, {
        ...clinic,
        googleReviewUrl: "https://g.page/r/abc",
      }),
      false,
    );
    assert.equal(missingClinicValue({} as never, clinic), false);
  });
});
