import type { VooneSession } from "./auth-shared.ts";

/**
 * The pure UI rules of test mode ("Modo prueba"). Which surfaces show, which are hidden and what
 * the banner says are decided here from the session (and the backend's status), so the screens
 * only read flags and this file is the one place a rule is tested. No `next/*` imports.
 *
 * The flags are cosmetic: the backend and the route handlers refuse the hidden actions on their
 * own (403 SANDBOX_ACTION_BLOCKED). Hiding them keeps a button from leading to a refusal.
 */

/** What `GET /api/staff/sandbox/status` says about the centre's twin (the fields the UI reads). */
export interface SandboxStatus {
  /** Test mode is on for this centre (feature enabled, owner or manager). */
  available: boolean;
  /** The twin has been created. */
  exists: boolean;
  /** The centre's programme changed after the twin copied it: Reiniciar re-copies it. */
  stale: boolean;
}

type UiSession = Pick<VooneSession, "role" | "clinicId" | "sandbox">;

export interface SandboxUi {
  /** The "Modo prueba" entry in the profile menu: owner or manager, outside test mode, when available. */
  showToggle: boolean;
  /** The strip with Salir and Reiniciar: the session is a sandbox. */
  showBanner: boolean;
  hideBilling: boolean;
  hideTeam: boolean;
  hidePassword: boolean;
  /** The public sign-up and club links, and their QR and PDF. */
  hidePublicLinks: boolean;
  /** The general Voone-ticket panels (rewards, levels, others). The treatments editor's stays. */
  hideVooneTickets: boolean;
  /** "Desactivar centro" in Ajustes: a mailto to Voone support, a real-world action. */
  hideDeactivation: boolean;
  /** Keys the tutorial's saved progress: the session's clinic, so real and test progress are apart. */
  tourScope: string;
  /** Only the real scope may fall back to the progress saved before the scope existed. */
  tourReadsLegacy: boolean;
}

const TOGGLE_ROLES = ["owner", "manager"];

export const sandboxUi = (session: UiSession, status: SandboxStatus | null): SandboxUi => {
  const inSandbox = session.sandbox === true;

  return {
    showToggle: !inSandbox && TOGGLE_ROLES.includes(session.role) && status?.available === true,
    showBanner: inSandbox,
    hideBilling: inSandbox,
    hideTeam: inSandbox,
    hidePassword: inSandbox,
    hidePublicLinks: inSandbox,
    hideVooneTickets: inSandbox,
    hideDeactivation: inSandbox,
    tourScope: session.clinicId,
    tourReadsLegacy: !inSandbox,
  };
};

/** The short line a hidden surface shows instead of itself. */
export const SANDBOX_UNAVAILABLE_TEXT = "No disponible en modo prueba";

export const SANDBOX_BANNER_TEXT = "Modo prueba: nada de esto afecta a tu negocio";
export const SANDBOX_ISOLATED_TEXT = "Es una copia de tu centro, con sus propios miembros, puntos y actividad.";
export const SANDBOX_STALE_TEXT = "Tu programa ha cambiado: reinicia para verlo";

/** Shown wherever a pass was issued while Google Wallet is still in demo mode (`googlePreview: true`). */
export const GOOGLE_PREVIEW_TEXT = "Vista previa de Google: en modo prueba solo se emite el pase de Apple por ahora.";

export type BannerKind = "normal" | "stale" | "notice" | "loop";

export interface BannerState {
  /** The page was rendered in test mode. */
  sandbox: boolean;
  /** The status says the programme changed after the twin copied it. */
  stale: boolean;
  /** The one-time notice left by a mode-change reload (`readModeNotice`). */
  notice: string | null;
  /** The error left when reloads would loop (`readModeLoopError`). */
  loopError: string | null;
}

/**
 * The message line of the banner, one of: the loop error, the one-time mode-change notice, the
 * stale line, the normal line. In that order, because each one hides what comes after it only
 * until it has been read. Null when there is nothing to say: a real page with no notice. A notice
 * and a loop error belong to a mode change, so they show on a real page too (leaving test mode
 * in another tab reloads this one into real mode, and the notice is how it explains itself).
 */
export const bannerText = (state: BannerState): { kind: BannerKind; text: string } | null => {
  if (state.loopError) return { kind: "loop", text: state.loopError };
  if (state.notice) return { kind: "notice", text: state.notice };
  if (!state.sandbox) return null;
  if (state.stale) return { kind: "stale", text: SANDBOX_STALE_TEXT };

  return { kind: "normal", text: SANDBOX_BANNER_TEXT };
};

/**
 * The backend's status body as the UI reads it, or null when it is not a plain object. A flag is
 * true only when it is the boolean `true`: anything doubtful reads as "no".
 */
export const parseSandboxStatus = (body: unknown): SandboxStatus | null => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;

  const record = body as Record<string, unknown>;

  return {
    available: record.available === true,
    exists: record.exists === true,
    stale: record.stale === true,
  };
};

const FALLBACK_BY_CODE: Record<string, string> = {
  SANDBOX_DISABLED: "El modo prueba no está disponible ahora mismo.",
  SANDBOX_FORBIDDEN: "Solo la persona propietaria o responsable del centro puede usar el modo prueba.",
  SANDBOX_NOT_FOUND: "La copia de prueba todavía no existe.",
  SANDBOX_UNAVAILABLE: "El modo prueba no está disponible.",
};

const GENERIC_ERROR = "No se ha podido completar la acción. Inténtalo de nuevo.";

/** The line shown when entering, leaving or resetting fails: the backend's Spanish message first. */
export const sandboxErrorMessage = (_status?: number, code?: string, message?: string): string => {
  if (message && message.trim()) return message;
  if (code && FALLBACK_BY_CODE[code]) return FALLBACK_BY_CODE[code];

  return GENERIC_ERROR;
};

export interface TestMember {
  name: string;
  email: string;
  phone: string;
}

/**
 * A made-up member for test mode, from a number and a seed. Pure and deterministic: the same n and
 * seed give the same member. `n` names it ("Prueba Cliente n"); the seed makes the email and phone
 * unique per click, because the backend answers a sign-up whose email OR phone matches an existing
 * member as that member (a reused number, after a test member was deleted, looked like a success
 * that created nothing). Callers pass a fresh seed per click (time plus random digits).
 *
 * The phone is a Spanish mobile (+34, then 6 or 7, then eight digits) taken from the seed's last
 * 2e8 values, so consecutive seeds never repeat one, and the email uses the reserved `.test` domain,
 * so nothing can ever be delivered to it.
 */
export const makeTestMember = (n: number, seed: number): TestMember => {
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError("makeTestMember needs a positive whole number");
  }

  if (!Number.isSafeInteger(seed) || seed < 0) {
    throw new RangeError("makeTestMember needs a non-negative safe integer seed");
  }

  const digits = seed % 200_000_000;

  return {
    name: `Prueba Cliente ${n}`,
    email: `prueba+${n}-${seed.toString(36)}@example.test`,
    phone: `+34${digits % 2 === 0 ? 6 : 7}${String(Math.floor(digits / 2)).padStart(8, "0")}`,
  };
};
