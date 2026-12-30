import type { Member, MemberKind, NotificationSegmentInput } from "./api-client.ts";

/**
 * The pure rules behind the "test member" screens: the Todos / Reales / Test switch, the empty
 * states under it, the CSV both exports share, and the create form's messages. No `next/*` and no
 * `server-only`, so each rule is unit-tested; the screens only render what these return.
 */

const KINDS: readonly MemberKind[] = ["all", "real", "test"];

const isKind = (value: unknown): value is MemberKind =>
  typeof value === "string" && (KINDS as readonly string[]).includes(value);

/** The members screen's switch, in the order it shows them. */
export const MEMBER_KINDS: readonly MemberKind[] = KINDS;

export const kindLabel = (kind: MemberKind): string =>
  kind === "real" ? "Reales" : kind === "test" ? "Test" : "Todos";

/** The clinic's real and test member counts (X-Real-Count, X-Test-Count); null when unsent. */
export type KindCounts = { real: number | null; test: number | null };

/** How many members the selected kind covers across the clinic; null when a needed count is unknown. */
export const kindTotal = (kind: MemberKind, counts: KindCounts): number | null => {
  if (kind === "real") return counts.real;
  if (kind === "test") return counts.test;

  return counts.real === null || counts.test === null ? null : counts.real + counts.test;
};

export type EmptyStateCopy = {
  /** "empty": nobody of this kind yet (the screen adds its call to action); "no-results": a filter hides them. */
  variant: "empty" | "no-results";
  title: string;
  message: string;
};

/**
 * What an empty page says. `filtered` is a search or tier. With the real members chosen and only
 * test members in the clinic, nothing is wrong and nothing is missing, so it is "Sin resultados",
 * never "Aún no hay miembros".
 */
export const emptyStateFor = (
  kind: MemberKind,
  counts: KindCounts,
  filtered = false,
): EmptyStateCopy => {
  if (filtered) {
    return {
      variant: "no-results",
      title: "Sin resultados",
      message: "No hay miembros que coincidan con la búsqueda actual.",
    };
  }

  if (kind === "test") {
    return counts.test === null || counts.test === 0
      ? {
          variant: "empty",
          title: "Aún no hay miembros de prueba",
          message: "Añade uno para probar tarjetas, puntos y avisos sin afectar a tus cifras.",
        }
      : {
          variant: "no-results",
          title: "Sin resultados",
          message: "No hay miembros de prueba que coincidan.",
        };
  }

  if (kind === "real" && (counts.test ?? 0) > 0 && counts.real === 0) {
    return {
      variant: "no-results",
      title: "Sin resultados",
      message: "Todos los miembros son de prueba. Elige «Test» o «Todos» para verlos.",
    };
  }

  return {
    variant: "empty",
    title: "Aún no hay miembros",
    message: "Cuando alguien se dé de alta en tu club aparecerá aquí.",
  };
};

/**
 * The `kind` of a request's query string as a query string of its own, or "" when it names none
 * (or one the backend does not know). The tiers proxy forwards this and nothing else of the query.
 */
export const kindQuery = (search: string): string => {
  const kind = new URLSearchParams(search).get("kind");

  return isKind(kind) ? `?kind=${kind}` : "";
};

/**
 * Whether the create form is offered: owner or manager (reception cannot, the proxy answers 403),
 * and not in the Voone admin view of a clinic (`scopeClinicId` is set there).
 */
export const canAddTestMember = (role: string, scopeClinicId?: string): boolean =>
  !scopeClinicId && (role === "owner" || role === "manager");

/** Header of both member CSV exports (members screen and Ajustes), so they cannot drift. */
export const MEMBER_CSV_HEADERS = [
  "Nombre",
  "Código",
  "Identificación",
  "Email",
  "Nivel",
  "Puntos",
  "Dinero gastado",
  "Última visita",
  "Test",
];

/** One member as a CSV row, in `MEMBER_CSV_HEADERS` order. */
export const csvRow = (member: Member): Array<string | number> => [
  member.name,
  member.code ?? "",
  member.identity,
  member.email ?? "",
  member.tier,
  member.points,
  member.moneySpent,
  member.lastVisitedAt ?? "",
  member.isTest === true ? "Sí" : "No",
];

const csvCell = (value: string | number | null | undefined) =>
  `"${String(value ?? "").replaceAll('"', '""')}"`;

/** The whole CSV text (header and one line per member), every cell quoted as the exports always did. */
export const membersCsv = (members: Member[]): string =>
  [MEMBER_CSV_HEADERS, ...members.map(csvRow)]
    .map((row) => row.map(csvCell).join(","))
    .join("\n");

const CREATE_FAILED = "No se ha podido crear el miembro de prueba. Inténtalo de nuevo.";

/**
 * The line the create form shows when the backend refuses. The 409s that need explaining are
 * worded here; any other refusal shows the backend's own Spanish message when it sent one
 * (TEST_MEMBER_CONTACT belongs to the public sign-up and lands here too).
 */
export const testMemberErrorMessage = (error: {
  status?: number;
  code?: string;
  detail?: string;
}): string => {
  if (error.code === "MEMBER_KIND_MISMATCH") {
    return "Ese email o teléfono ya pertenece a un miembro real, y un miembro de prueba no puede compartirlo. Usa otro email y otro móvil a los que tengas acceso.";
  }

  if (error.code === "MEMBER_EMAIL_IN_USE") {
    return error.detail?.trim()
      ? error.detail
      : "Ese email ya lo usa otro miembro de prueba. Usa otro email.";
  }

  if (error.code === "MEMBER_MATCH_AMBIGUOUS") {
    return "Varios miembros coinciden con esos datos. Revisa el teléfono y el email.";
  }

  if (error.status === 403) {
    return "Solo la persona propietaria o responsable del centro puede añadir miembros de prueba.";
  }

  return error.detail?.trim() ? error.detail : CREATE_FAILED;
};

/** Why a typed referral code was not applied, by the reason codes the backend sends. */
const REFERRAL_REASONS: Record<string, string> = {
  no_referrer: "ningún miembro tiene ese código",
  no_program: "el centro no tiene un programa de referidos activo",
  KIND_MISMATCH:
    "un miembro de prueba solo puede usar el código de otro miembro de prueba, y uno real solo el de otro real",
  self: "no se puede usar el propio código",
  too_late: "es demasiado tarde para aplicar un código a este miembro",
  already_referred: "este miembro ya tenía un referido",
  existing_member: "ese miembro ya existía, los referidos solo cuentan para miembros nuevos",
  referrals_unavailable: "los referidos no están disponibles ahora mismo",
  error: "no se pudo aplicar",
};

const REFERRAL_FALLBACK = "no se pudo aplicar";

/**
 * The extra success line when a referral code was typed: whether it was applied and, if not, why
 * (the backend's reason code in Spanish; an unknown code reads as a generic "could not apply").
 * Null when no code was typed (`typed` false).
 */
export const referralNote = (
  referral: { recorded: boolean; reason?: string } | undefined,
  typed: boolean,
): string | null => {
  if (!typed) return null;
  if (referral?.recorded) return "Código de referido aplicado.";
  if (!referral?.reason) return "Código de referido no aplicado.";

  const reason = Object.hasOwn(REFERRAL_REASONS, referral.reason)
    ? REFERRAL_REASONS[referral.reason]
    : REFERRAL_FALLBACK;

  return `Código de referido no aplicado: ${reason}.`;
};

export type TestMemberOutcome = {
  /** "not-test": the server returned a member it did not flag as test; show an error, not success. */
  kind: "created" | "updated" | "not-test";
  message: string;
  showTestBadge: boolean;
};

/**
 * What the create form reports. `created` is the backend's 201 (a new member) versus 200 (an
 * existing test member matched and updated), passed through by the proxy. The Test badge shows
 * only for a member the server itself flagged `isTest: true`; anything else is an error, never a
 * success line with a badge the member does not have.
 */
export const testMemberOutcome = (result: {
  member: { name: string; isTest?: boolean };
  created?: boolean;
}): TestMemberOutcome => {
  if (result.member.isTest !== true) {
    return {
      kind: "not-test",
      message:
        "El servidor no ha marcado el miembro como de prueba, así que no se muestra como creado. Revisa la lista de miembros y avisa a Voone.",
      showTestBadge: false,
    };
  }

  if (result.created === false) {
    return {
      kind: "updated",
      message:
        "Ya existía un miembro de prueba con ese email o móvil; se han actualizado su nombre, email y móvil.",
      showTestBadge: true,
    };
  }

  return { kind: "created", message: `Pase creado para ${result.member.name}`, showTestBadge: true };
};

/**
 * A member's name with the test tag, as plain text, for the notices and labels that cannot carry
 * the badge component.
 */
export const memberLabel = (member: Pick<Member, "name" | "isTest">): string =>
  member.isTest === true ? `${member.name} (Test)` : member.name;

/** The one line under audience sizes and send buttons: test members get the message, not the count. */
export const AUDIENCE_TEST_NOTE = "Los miembros de prueba reciben los envíos pero no se cuentan.";

/** The send screen's "Solo miembros de prueba" option; not an id a saved audience can have (those are UUIDs). */
export const TEST_ONLY_AUDIENCE = "testOnly";

/** The helper under the Segmento select while the test-only audience is chosen. */
export const AUDIENCE_TEST_ONLY_NOTE =
  "Solo recibirán este mensaje tus miembros de prueba. No cuenta en tus métricas ni en tu cupo.";

/** The test-only audience is offered only when the clinic has a test member to send to. */
export const offerTestOnlyAudience = (testCount: number | null | undefined): boolean =>
  typeof testCount === "number" && testCount > 0;

/** The select option's text, with the count once it is known. */
export const testOnlyAudienceLabel = (testCount: number | null | undefined): string => {
  const label = "Solo miembros de prueba";

  if (typeof testCount !== "number") return label;

  return `${label} · ${testCount} ${testCount === 1 ? "persona" : "personas"}`;
};

/**
 * The notes on the send screen. The test-only audience says, under the Segmento select, that only
 * testers receive it and it is not counted; every other audience keeps the general line by the
 * send button (test members get the message but are not counted).
 */
export const audienceNotes = (
  audience: string,
): { underSelect: string | null; general: string | null } =>
  audience === TEST_ONLY_AUDIENCE
    ? { underSelect: AUDIENCE_TEST_ONLY_NOTE, general: null }
    : { underSelect: null, general: AUDIENCE_TEST_NOTE };

/**
 * The criteria a segment send targets for the chosen audience (everything but "all members", which
 * is a broadcast), or undefined when the audience no longer exists: a saved audience deleted
 * elsewhere, or the test-only one once the test members are gone. The screen refuses to send then.
 */
export const segmentCriteriaFor = (
  audience: string,
  saved: ReadonlyArray<{ id: string; criteria: NotificationSegmentInput }>,
  testCount: number | null | undefined,
): NotificationSegmentInput | undefined => {
  if (audience === "activeBono") return { activeBono: true };
  if (audience === TEST_ONLY_AUDIENCE) {
    return offerTestOnlyAudience(testCount) ? { testOnly: true } : undefined;
  }

  return saved.find((row) => row.id === audience)?.criteria;
};

/**
 * The template save's confirmation. `eligible` is the backend's count of real members holding a
 * card; the refresh also reaches the test members' cards, which are not counted, so zero does not
 * mean there are no cards.
 */
export const refreshConfirmMessage = (eligible: number): string => {
  if (eligible === 1) return "Se actualizará 1 tarjeta";
  if (eligible > 1) return `Se actualizarán ${eligible.toLocaleString("es-ES")} tarjetas`;

  return "Todavía no hay tarjetas de clientes emitidas; el cambio se aplicará a las nuevas (y a las de prueba, que no se cuentan).";
};

/**
 * The admin's confirm before deleting a bono plan. `issuedCount` counts real members only, but the
 * backend retires (not deletes) a plan that anyone holds, a test member included, so zero does
 * not promise a permanent delete.
 */
export const bonoDeleteMessage = (planName: string, issuedCount: number): string =>
  issuedCount > 0
    ? `Delete "${planName}"? Clients already hold it, so it will be retired instead and their progress is kept.`
    : `Delete "${planName}"? If a test member holds it (test members are not counted above), it will be retired instead and their progress is kept; otherwise this cannot be undone.`;
