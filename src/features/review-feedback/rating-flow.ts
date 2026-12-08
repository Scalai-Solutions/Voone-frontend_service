import type { FeedbackDestination } from "@/lib/api-client";

/**
 * The public rating page's rules (/opina/<token>), kept free of React so they can be tested.
 * Copy is the client's own (Spanish); the backend decides where the stars lead.
 */

export const STAR_COUNT = 5;

/** How long the progress bar runs before the page moves on to Google or the form. */
export const REDIRECT_MS = 3500;

/** The star under a pointer at `x`, for a row of stars starting at `left` and `width` wide. */
export const starAt = (
  x: number,
  left: number,
  width: number,
  count: number = STAR_COUNT,
): number => {
  if (!(width > 0)) return 1;

  const star = Math.ceil(((x - left) / width) * count);

  return Math.min(count, Math.max(1, star));
};

/** The star the arrow keys, Home or End move to from `current` (0 = none yet); null for other keys. */
export const starForKey = (
  key: string,
  current: number,
  count: number = STAR_COUNT,
): number | null => {
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return Math.min(count, Math.max(1, current + 1));
    case "ArrowLeft":
    case "ArrowDown":
      return Math.max(1, current - 1);
    case "Home":
      return 1;
    case "End":
      return count;
    default:
      return null;
  }
};

/** "1 estrella", "4 estrellas". */
export const starLabel = (stars: number): string =>
  `${stars} ${stars === 1 ? "estrella" : "estrellas"}`;

/** Whole percent of the bar after `elapsed` of `duration`. Reduced motion moves it in quarters. */
export const progressPercent = (
  elapsed: number,
  duration: number,
  stepped = false,
): number => {
  const percent =
    duration > 0
      ? Math.min(100, Math.max(0, Math.floor((elapsed / duration) * 100)))
      : 100;

  return stepped ? Math.floor(percent / 25) * 25 : percent;
};

export interface OutcomeCopy {
  title: string;
  text: string;
  /** The line above the progress bar; null when there is nowhere to go. */
  redirecting: string | null;
  /** The button that goes there now; null when there is nowhere to go. */
  action: string | null;
}

export const GOOGLE_ACTION = "Dejar reseña en Google";

/** What the page says after the stars, by where they lead. */
export const outcomeCopy = (destination: FeedbackDestination): OutcomeCopy => {
  switch (destination) {
    case "GOOGLE":
      return {
        title: "¡Nos alegra saber que has disfrutado de tu visita!",
        text: "Muchas gracias por tu confianza. Un minuto de tu tiempo puede marcar una gran diferencia para nosotros. Comparte tu experiencia en Google y ayúdanos a seguir creciendo.",
        redirecting: "Te llevamos a Google para dejar tu reseña…",
        action: GOOGLE_ACTION,
      };
    case "FORM":
      return {
        title: "¡Gracias por tu valoración!",
        text: "Queremos seguir mejorando. ¿Hay algo que podríamos hacer mejor en tu próxima visita?",
        redirecting: "Te llevamos a un breve formulario…",
        action: "Ir al formulario",
      };
    case "NONE":
      return {
        title: "¡Gracias por tu valoración!",
        text: "Hemos recibido tu opinión. Nos ayuda mucho a seguir mejorando.",
        redirecting: null,
        action: null,
      };
  }
};

const HEX = /^#([0-9a-f]{6})$/i;

/** Relative luminance (WCAG) of a #rrggbb colour. */
const luminance = (hex: string): number => {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 0xff) / 255;

    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
};

export const DEFAULT_ACCENT = "#2d211e";

/**
 * The clinic's pass colour for the progress bar, when it stands out on the page's light beige
 * (at least 3:1, the contrast WCAG asks of a graphic); otherwise the page's own dark brown.
 */
export const accentColor = (color: string | null | undefined): string => {
  if (!color || !HEX.test(color)) return DEFAULT_ACCENT;

  const track = luminance("#efe6dc");
  const contrast = (track + 0.05) / (luminance(color) + 0.05);

  return contrast >= 3 ? color : DEFAULT_ACCENT;
};
