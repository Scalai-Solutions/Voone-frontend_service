import type { Member, MemberKind } from "./api-client.ts";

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
    return "Ese email o teléfono ya pertenece a un miembro real, y un miembro de prueba no puede compartirlo. Usa tu propio email y teléfono.";
  }

  if (error.code === "MEMBER_MATCH_AMBIGUOUS") {
    return "Varios miembros coinciden con esos datos. Revisa el teléfono y el email.";
  }

  if (error.status === 403) {
    return "Solo la persona propietaria o responsable del centro puede añadir miembros de prueba.";
  }

  return error.detail?.trim() ? error.detail : CREATE_FAILED;
};

/**
 * The extra success line when a referral code was typed: whether it was applied and, if not, why.
 * Null when no code was typed (`typed` false).
 */
export const referralNote = (
  referral: { recorded: boolean; reason?: string } | undefined,
  typed: boolean,
): string | null => {
  if (!typed) return null;
  if (referral?.recorded) return "Código de referido aplicado.";

  return referral?.reason
    ? `Código de referido no aplicado: ${referral.reason}`
    : "Código de referido no aplicado.";
};
