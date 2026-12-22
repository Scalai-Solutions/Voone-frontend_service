import type { RatingOutcome } from "@/lib/api-client";

/**
 * The public rating page's rules (/opina/<token>), kept free of React so they can be tested.
 * Copy is the client's own (Spanish); the backend decides where the stars lead.
 */

export const STAR_COUNT = 5;

/** Only a perfect rating is asked for a Google review; below it, the page asks for a comment. */
export const GOOGLE_MIN_RATING = 5;

/** Longest comment the backend keeps, in characters. */
export const MAX_COMMENT_LENGTH = 2000;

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

export const GOOGLE_ACTION = "Dejar reseña en Google";

/** The quiet link under the comment box: Google's policy keeps a way there for every rating. */
export const GOOGLE_QUIET_ACTION = "También puedes dejar tu opinión en Google";

/**
 * What the page shows after the stars. The page never moves on by itself:
 * - GOOGLE: 5 stars, with a prominent button to the clinic's Google reviews;
 * - COMMENT: 1-4 stars, a free-text box kept in Voone for the clinic;
 * - THANKS: 5 stars at a clinic with no Google link.
 */
export type ResultKind = "GOOGLE" | "COMMENT" | "THANKS";

export const resultKind = (
  outcome: Pick<RatingOutcome, "rating" | "destination" | "asksComment" | "url">,
): ResultKind => {
  if (outcome.asksComment ?? outcome.rating < GOOGLE_MIN_RATING) return "COMMENT";

  return outcome.destination === "GOOGLE" && outcome.url ? "GOOGLE" : "THANKS";
};

export interface ResultCopy {
  title: string;
  text: string;
}

export const resultCopy = (kind: ResultKind): ResultCopy => {
  switch (kind) {
    case "GOOGLE":
      return {
        title: "¡Nos alegra saber que has disfrutado de tu visita!",
        text: "Muchas gracias por tu confianza. ¿Nos ayudas dejando tu reseña en Google? Solo te llevará un minuto y para nosotros marca una gran diferencia.",
      };
    case "COMMENT":
      return {
        title: "¡Gracias por tu valoración!",
        text: "Queremos seguir mejorando. ¿Qué podríamos hacer mejor en tu próxima visita?",
      };
    case "THANKS":
      return {
        title: "¡Gracias por tu valoración!",
        text: "Hemos recibido tu opinión. Nos ayuda mucho a seguir mejorando.",
      };
  }
};

/** After the comment is sent. */
export const COMMENT_SENT_COPY: ResultCopy = {
  title: "¡Gracias por contárnoslo!",
  text: "Hemos recibido tu comentario. El equipo lo leerá para seguir mejorando.",
};
