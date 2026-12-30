import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Member } from "./api-client.ts";
import {
  AUDIENCE_TEST_NOTE,
  AUDIENCE_TEST_ONLY_NOTE,
  MEMBER_CSV_HEADERS,
  TEST_ONLY_AUDIENCE,
  bonoDeleteMessage,
  canAddTestMember,
  csvRow,
  emptyStateFor,
  kindLabel,
  kindQuery,
  kindTotal,
  audienceNotes,
  memberLabel,
  membersCsv,
  offerTestOnlyAudience,
  referralNote,
  refreshConfirmMessage,
  segmentCriteriaFor,
  testMemberErrorMessage,
  testMemberOutcome,
  testOnlyAudienceLabel,
} from "./member-kind.ts";

const member = (over: Partial<Member> = {}): Member => ({
  id: "m1",
  name: "Ana Pérez",
  code: "C-001",
  identity: "+34612345678",
  email: "ana@example.com",
  templateId: "t1",
  templateName: "Club",
  points: 120,
  moneySpent: 85.5,
  lastVisitedAt: "2026-12-01T10:00:00.000Z",
  tier: "Plata",
  walletStatus: { google: "not_added", apple: "added" },
  history: [],
  ...over,
});

describe("kindLabel", () => {
  it("names each kind in Spanish", () => {
    assert.equal(kindLabel("all"), "Todos");
    assert.equal(kindLabel("real"), "Reales");
    assert.equal(kindLabel("test"), "Test");
  });
});

describe("kindTotal", () => {
  it("adds up what the selected kind shows", () => {
    assert.equal(kindTotal("all", { real: 5, test: 2 }), 7);
    assert.equal(kindTotal("real", { real: 5, test: 2 }), 5);
    assert.equal(kindTotal("test", { real: 5, test: 2 }), 2);
  });

  it("is unknown when the backend did not send the counts", () => {
    assert.equal(kindTotal("all", { real: null, test: 2 }), null);
    assert.equal(kindTotal("real", { real: null, test: null }), null);
    assert.equal(kindTotal("test", { real: null, test: 3 }), 3);
  });
});

describe("emptyStateFor", () => {
  it("says there are no results, not that there are no members, when only test members exist and Reales is chosen", () => {
    const state = emptyStateFor("real", { real: 0, test: 3 });

    assert.equal(state.variant, "no-results");
    assert.equal(state.title, "Sin resultados");
    assert.match(state.message, /prueba/i);
  });

  it("says there are no members yet when the clinic has none at all", () => {
    assert.equal(emptyStateFor("all", { real: 0, test: 0 }).title, "Aún no hay miembros");
    assert.equal(emptyStateFor("real", { real: 0, test: 0 }).title, "Aún no hay miembros");
    assert.equal(emptyStateFor("all", { real: 0, test: 0 }).variant, "empty");
  });

  it("a search or tier with no match is always a plain no-results", () => {
    const state = emptyStateFor("all", { real: 4, test: 1 }, true);

    assert.equal(state.variant, "no-results");
    assert.equal(state.title, "Sin resultados");
  });

  it("Test with no test members yet invites to add one", () => {
    const state = emptyStateFor("test", { real: 4, test: 0 });

    assert.equal(state.variant, "empty");
    assert.equal(state.title, "Aún no hay miembros de prueba");
  });

  it("falls back to the plain empty state when the counts are unknown", () => {
    assert.equal(emptyStateFor("all", { real: null, test: null }).title, "Aún no hay miembros");
  });
});

describe("csvRow", () => {
  it("ends with the Test column, Sí for a test member and No for a real one", () => {
    const real = csvRow(member());
    const test = csvRow(member({ isTest: true }));

    assert.equal(MEMBER_CSV_HEADERS[MEMBER_CSV_HEADERS.length - 1], "Test");
    assert.equal(real.length, MEMBER_CSV_HEADERS.length);
    assert.equal(real[real.length - 1], "No");
    assert.equal(test[test.length - 1], "Sí");
  });

  it("treats an older backend's missing flag as a real member", () => {
    assert.equal(csvRow(member({ isTest: undefined })).at(-1), "No");
  });

  it("carries the member's columns in header order", () => {
    assert.deepEqual(csvRow(member()), [
      "Ana Pérez",
      "C-001",
      "+34612345678",
      "ana@example.com",
      "Plata",
      120,
      85.5,
      "2026-12-01T10:00:00.000Z",
      "No",
    ]);
    assert.deepEqual(MEMBER_CSV_HEADERS, [
      "Nombre",
      "Código",
      "Identificación",
      "Email",
      "Nivel",
      "Puntos",
      "Dinero gastado",
      "Última visita",
      "Test",
    ]);
  });

  it("leaves missing values blank", () => {
    const row = csvRow(member({ code: null, email: undefined, lastVisitedAt: null }));

    assert.equal(row[1], "");
    assert.equal(row[3], "");
    assert.equal(row[7], "");
  });
});

describe("membersCsv", () => {
  it("quotes every cell and doubles the quotes inside one, as the exports always did", () => {
    const csv = membersCsv([member({ name: 'Ana "la Test" Pérez', isTest: true })]);
    const [header, line] = csv.split("\n");

    assert.equal(
      header,
      '"Nombre","Código","Identificación","Email","Nivel","Puntos","Dinero gastado","Última visita","Test"',
    );
    assert.equal(
      line,
      '"Ana ""la Test"" Pérez","C-001","+34612345678","ana@example.com","Plata","120","85.5","2026-12-01T10:00:00.000Z","Sí"',
    );
  });

  it("is just the header for no members", () => {
    assert.equal(membersCsv([]).split("\n").length, 1);
  });
});

describe("kindQuery", () => {
  it("keeps a known kind and nothing else of the query", () => {
    assert.equal(kindQuery("?kind=real&q=ana&limit=9999"), "?kind=real");
    assert.equal(kindQuery("kind=test"), "?kind=test");
    assert.equal(kindQuery("?kind=all"), "?kind=all");
  });

  it("drops an unknown kind and an absent query", () => {
    assert.equal(kindQuery("?kind=everything"), "");
    assert.equal(kindQuery("?q=ana"), "");
    assert.equal(kindQuery(""), "");
  });
});

describe("canAddTestMember", () => {
  it("is for owner and manager in their own clinic", () => {
    assert.equal(canAddTestMember("owner"), true);
    assert.equal(canAddTestMember("manager"), true);
  });

  it("is not for reception or Voone admins", () => {
    assert.equal(canAddTestMember("staff"), false);
    assert.equal(canAddTestMember("voone_admin"), false);
  });

  it("is hidden in the Voone admin view of a clinic", () => {
    assert.equal(canAddTestMember("owner", "clinic-1"), false);
  });
});

describe("testMemberErrorMessage", () => {
  it("does not send an owner who is already a client to 'use your own' contact", () => {
    const message = testMemberErrorMessage({ status: 409, code: "MEMBER_KIND_MISMATCH" });

    assert.doesNotMatch(message, /tu propio/);
    assert.match(message, /Usa otro email y otro móvil a los que tengas acceso\./);
  });

  it("shows the message of an email another tester already uses", () => {
    assert.equal(
      testMemberErrorMessage({
        status: 409,
        code: "MEMBER_EMAIL_IN_USE",
        detail: "Ese email ya lo usa otro miembro de prueba. Usa otro email.",
      }),
      "Ese email ya lo usa otro miembro de prueba. Usa otro email.",
    );
    assert.match(testMemberErrorMessage({ status: 409, code: "MEMBER_EMAIL_IN_USE" }), /otro miembro de prueba/);
  });

  it("explains a contact that belongs to a real member", () => {
    assert.match(
      testMemberErrorMessage({ status: 409, code: "MEMBER_KIND_MISMATCH", detail: "x" }),
      /miembro real/,
    );
  });

  it("explains an ambiguous match", () => {
    assert.match(
      testMemberErrorMessage({ status: 409, code: "MEMBER_MATCH_AMBIGUOUS" }),
      /teléfono y el email/,
    );
  });

  it("explains reception cannot add test members", () => {
    assert.match(testMemberErrorMessage({ status: 403, code: "FORBIDDEN" }), /propietari/);
  });

  it("shows the backend's own Spanish message for anything else, else a generic line", () => {
    assert.equal(
      testMemberErrorMessage({ status: 409, code: "TEST_MEMBER_CONTACT", detail: "Ese contacto es de prueba." }),
      "Ese contacto es de prueba.",
    );
    assert.equal(
      testMemberErrorMessage({ status: 500 }),
      "No se ha podido crear el miembro de prueba. Inténtalo de nuevo.",
    );
  });
});

describe("referralNote", () => {
  it("is silent when no code was typed", () => {
    assert.equal(referralNote(undefined, false), null);
  });

  it("confirms a recorded referral", () => {
    assert.equal(referralNote({ recorded: true }, true), "Código de referido aplicado.");
  });

  it("says in Spanish why each code the backend sends was not applied", () => {
    const expected: Record<string, RegExp> = {
      no_referrer: /ning[uú]n miembro/,
      no_program: /programa de referidos/,
      KIND_MISMATCH: /un miembro de prueba solo puede usar el código de otro miembro de prueba, y uno real solo el de otro real/,
      self: /propio código/,
      too_late: /demasiado tarde/,
      already_referred: /ya tenía un referido/,
      existing_member: /ese miembro ya existía, los referidos solo cuentan para miembros nuevos/,
      referrals_unavailable: /no están disponibles/,
      error: /no se pudo aplicar/,
    };

    for (const [reason, pattern] of Object.entries(expected)) {
      const note = referralNote({ recorded: false, reason }, true);

      assert.match(note ?? "", /^Código de referido no aplicado: /, reason);
      assert.match(note ?? "", pattern, reason);
      assert.ok(!note?.includes(reason), `${reason} printed raw`);
    }
  });

  it("falls back to a generic reason for a code it does not know", () => {
    assert.equal(
      referralNote({ recorded: false, reason: "algo_nuevo" }, true),
      "Código de referido no aplicado: no se pudo aplicar.",
    );
  });

  it("still says it was not applied when the backend sent no reason or no result", () => {
    assert.equal(referralNote({ recorded: false }, true), "Código de referido no aplicado.");
    assert.equal(referralNote(undefined, true), "Código de referido no aplicado.");
  });
});

describe("memberLabel", () => {
  it("names a real member as is and tags a test member in plain text (notices cannot carry a badge)", () => {
    assert.equal(memberLabel({ name: "Ana", isTest: false }), "Ana");
    assert.equal(memberLabel({ name: "Ana" }), "Ana");
    assert.equal(memberLabel({ name: "Ana", isTest: true }), "Ana (Test)");
  });
});

describe("AUDIENCE_TEST_NOTE", () => {
  it("is the one agreed line", () => {
    assert.equal(AUDIENCE_TEST_NOTE, "Los miembros de prueba reciben los envíos pero no se cuentan.");
  });
});

describe("refreshConfirmMessage", () => {
  it("says how many client cards the backend counted (real members only)", () => {
    assert.equal(refreshConfirmMessage(1), "Se actualizará 1 tarjeta");
    assert.equal(refreshConfirmMessage(1200), `Se actualizarán ${(1200).toLocaleString("es-ES")} tarjetas`);
  });

  it("does not claim there are no cards when only test cards may exist", () => {
    assert.equal(
      refreshConfirmMessage(0),
      "Todavía no hay tarjetas de clientes emitidas; el cambio se aplicará a las nuevas (y a las de prueba, que no se cuentan).",
    );
  });
});

describe("bonoDeleteMessage", () => {
  it("tells a plan that clients hold it is retired, not deleted", () => {
    assert.match(bonoDeleteMessage("Bono 5", 3), /retired instead/);
  });

  it("does not promise a permanent delete when no real client holds it: a test member might", () => {
    const message = bonoDeleteMessage("Bono 5", 0);

    assert.doesNotMatch(message, /\? This cannot be undone\.$/);
    assert.match(message, /test member/);
    assert.match(message, /retired instead/);
  });
});

describe("testMemberOutcome", () => {
  const member = (isTest: boolean | undefined) => ({ name: "Ana", isTest });

  it("reports a new test member as created, with the Test badge", () => {
    assert.deepEqual(testMemberOutcome({ member: member(true), created: true }), {
      kind: "created",
      message: "Pase creado para Ana",
      showTestBadge: true,
    });
  });

  it("says the member already existed and was updated when the backend answered 200", () => {
    assert.deepEqual(testMemberOutcome({ member: member(true), created: false }), {
      kind: "updated",
      message:
        "Ya existía un miembro de prueba con ese email o móvil; se han actualizado su nombre, email y móvil.",
      showTestBadge: true,
    });
  });

  it("refuses to show success, or the badge, for a member the server did not flag as test", () => {
    for (const flag of [false, undefined]) {
      const outcome = testMemberOutcome({ member: member(flag), created: true });

      assert.equal(outcome.kind, "not-test");
      assert.equal(outcome.showTestBadge, false);
      assert.match(outcome.message, /^El servidor no ha marcado el miembro como de prueba/);
    }
  });
});

describe("the test-only send audience", () => {
  it("is offered only when the clinic has at least one test member", () => {
    assert.equal(offerTestOnlyAudience(2), true);
    assert.equal(offerTestOnlyAudience(1), true);
    assert.equal(offerTestOnlyAudience(0), false);
    assert.equal(offerTestOnlyAudience(null), false);
    assert.equal(offerTestOnlyAudience(undefined), false);
  });

  it("is labelled with the count, singular and plural", () => {
    assert.equal(testOnlyAudienceLabel(2), "Solo miembros de prueba · 2 personas");
    assert.equal(testOnlyAudienceLabel(1), "Solo miembros de prueba · 1 persona");
    assert.equal(testOnlyAudienceLabel(null), "Solo miembros de prueba");
  });

  it("has an id that cannot be a saved audience id and does not collide with the built-ins", () => {
    assert.notEqual(TEST_ONLY_AUDIENCE, "all");
    assert.notEqual(TEST_ONLY_AUDIENCE, "activeBono");
  });

  it("sends through the testOnly criterion", () => {
    assert.deepEqual(segmentCriteriaFor(TEST_ONLY_AUDIENCE, [], 2), { testOnly: true });
  });

  it("does not send to a test-only audience that vanished because the test members were deleted", () => {
    assert.equal(segmentCriteriaFor(TEST_ONLY_AUDIENCE, [], 0), undefined);
    assert.equal(segmentCriteriaFor(TEST_ONLY_AUDIENCE, [], null), undefined);
  });

  it("keeps the other audiences' criteria", () => {
    const saved = [{ id: "a1", criteria: { tier: "Gold" } }];

    assert.deepEqual(segmentCriteriaFor("activeBono", saved, 0), { activeBono: true });
    assert.deepEqual(segmentCriteriaFor("a1", saved, 0), { tier: "Gold" });
    assert.equal(segmentCriteriaFor("gone", saved, 3), undefined);
  });

  it("the helper under the select says only testers receive it and it is not counted; other audiences keep the general note", () => {
    assert.equal(
      AUDIENCE_TEST_ONLY_NOTE,
      "Solo recibirán este mensaje tus miembros de prueba. No cuenta en tus métricas ni en tu cupo.",
    );
    assert.deepEqual(audienceNotes(TEST_ONLY_AUDIENCE), {
      underSelect: AUDIENCE_TEST_ONLY_NOTE,
      general: null,
    });

    for (const audience of ["all", "activeBono", "a1"]) {
      assert.deepEqual(audienceNotes(audience), { underSelect: null, general: AUDIENCE_TEST_NOTE });
    }
  });
});
