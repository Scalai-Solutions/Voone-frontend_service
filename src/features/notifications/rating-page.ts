import type {
  AutomationCatalogEntry,
  AutomationSetting,
  NotificationSettings,
  NotificationSettingsPatch,
} from "@/lib/api-client";

/**
 * The review request's opt-in rating page, on the settings card: instead of linking straight to
 * Google, the message carries the client's own {feedback_link} every N visits. On the page,
 * 5 stars are asked to review the clinic on Google and 1-4 leave a comment kept in Voone.
 *
 * Shown only when both sides have it: the catalog entry declares `ratingPage` and the settings
 * carry `ratingPageEnabled`. An older backend sends neither, and the card stays as it was.
 */

export const FEEDBACK_LINK = "feedback_link";

type RatingPageClinic = Pick<NotificationSettings, "ratingPageEnabled" | "ratingEveryVisits">;

export const offersRatingPage = (
  entry: Pick<AutomationCatalogEntry, "ratingPage">,
  clinic: Pick<NotificationSettings, "ratingPageEnabled">,
): boolean => Boolean(entry.ratingPage) && typeof clinic.ratingPageEnabled === "boolean";

export const ratingPageOn = (
  entry: Pick<AutomationCatalogEntry, "ratingPage">,
  clinic: Pick<NotificationSettings, "ratingPageEnabled">,
): boolean => offersRatingPage(entry, clinic) && clinic.ratingPageEnabled === true;

/** The {variables} the copy may use: the event's own, plus the page's while it is on. */
export const allowedVariables = (
  entry: Pick<AutomationCatalogEntry, "variables" | "ratingPage">,
  clinic: Pick<NotificationSettings, "ratingPageEnabled">,
): string[] =>
  ratingPageOn(entry, clinic) && entry.ratingPage
    ? [...entry.variables, ...entry.ratingPage.variables]
    : entry.variables;

export const usesFeedbackLink = (text: string): boolean =>
  text.includes(`{${FEEDBACK_LINK}}`);

/** The original copy to restore: the page's message while it is on, the catalog default otherwise. */
export const originalCopy = (
  entry: Pick<AutomationCatalogEntry, "defaults" | "ratingPage">,
  pageOn: boolean,
): { header: string; body: string } => ({
  header: entry.defaults.header,
  body: pageOn && entry.ratingPage ? entry.ratingPage.body : entry.defaults.body,
});

export interface RatingPageDraft {
  enabled: boolean;
  /** As typed, so the field can be empty while editing. */
  everyVisits: string;
}

export const ratingPageDraftFrom = (
  entry: Pick<AutomationCatalogEntry, "ratingPage">,
  clinic: RatingPageClinic,
): RatingPageDraft => ({
  enabled: clinic.ratingPageEnabled === true,
  everyVisits: String(clinic.ratingEveryVisits ?? entry.ratingPage?.everyVisits.default ?? ""),
});

/** The whole number typed, or null when it is not one inside the range. */
export const parseEveryVisits = (
  text: string,
  range: { min: number; max: number },
): number | null => {
  if (!/^\d+$/.test(text.trim())) return null;

  const value = Number(text.trim());

  return value >= range.min && value <= range.max ? value : null;
};

/** What stops the block from being saved, in the words the card shows; null when it can be. */
export const ratingPageProblem = (
  entry: Pick<AutomationCatalogEntry, "ratingPage">,
  draft: RatingPageDraft,
): string | null => {
  const range = entry.ratingPage?.everyVisits;

  // Switched off, the fields are hidden and not saved (below): nothing there can block the save.
  if (!draft.enabled) return null;

  if (range && parseEveryVisits(draft.everyVisits, range) === null) {
    return `Escribe un número de visitas entre ${range.min} y ${range.max}.`;
  }
  return null;
};

/**
 * Everything the block changes, as one PATCH; null when nothing changed. The copy moves with the
 * switch so the message always matches the mode: switching on brings the page's message (unless
 * the clinic's already carries the link), switching off puts back the original Google message
 * wherever the copy still holds the link, which the backend refuses without the page.
 */
export const ratingPagePatch = (
  entry: Pick<AutomationCatalogEntry, "defaults" | "ratingPage">,
  clinic: RatingPageClinic,
  setting: Pick<AutomationSetting, "header" | "body">,
  draft: RatingPageDraft,
): NotificationSettingsPatch | null => {
  const range = entry.ratingPage?.everyVisits;
  const everyVisits = range ? parseEveryVisits(draft.everyVisits, range) : null;
  const wasOn = clinic.ratingPageEnabled === true;
  const patch: NotificationSettingsPatch = {};
  const copy: Partial<AutomationSetting> = {};

  if (draft.enabled !== wasOn) patch.ratingPageEnabled = draft.enabled;
  // The fields show only while the switch is on; switched off, whatever they hold is left as saved.
  if (draft.enabled && everyVisits !== null && everyVisits !== clinic.ratingEveryVisits) {
    patch.ratingEveryVisits = everyVisits;
  }

  if (draft.enabled && !wasOn && entry.ratingPage && !usesFeedbackLink(setting.body)) {
    copy.body = entry.ratingPage.body;
  }
  if (!draft.enabled && wasOn) {
    if (usesFeedbackLink(setting.body)) copy.body = entry.defaults.body;
    if (usesFeedbackLink(setting.header)) copy.header = entry.defaults.header;
  }
  if (Object.keys(copy).length > 0) patch.automations = { REVIEW_REQUEST: copy };

  return Object.keys(patch).length > 0 ? patch : null;
};
