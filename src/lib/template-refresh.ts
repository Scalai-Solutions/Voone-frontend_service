import type { TemplateRefreshStatus } from "./api-client.ts";

export const POLL_EVERY_MS = 10_000;

/** After a save: keep checking until a window closes, or until every card of the new change is either synced or failed. */
export interface RefreshPolling {
  /** Epoch ms when checking stops, whatever the counts say. */
  until: number;
  /** The last-change time seen before the save, to tell the new change from the old one. */
  previousChangeAt: string | null;
}

/**
 * How long to wait before the next refresh-status read, or false to stop. The counts are the
 * backend's, all over real members only (`cardsAtSave`, `syncedSince`, `failedSince` and
 * `eligible` share one predicate), so a test member's card is in neither side of the comparison:
 * a clinic with only test members saves `cardsAtSave: 0` and the polling stops at once.
 */
export const nextRefreshPoll = (
  polling: RefreshPolling | null,
  status: TemplateRefreshStatus | undefined,
  now: number,
): number | false => {
  if (!polling || now >= polling.until) return false;

  const isNewChange = status?.lastChange && status.lastChange.at !== polling.previousChangeAt;

  if (status?.lastChange && isNewChange && status.syncedSince + status.failedSince >= status.lastChange.cardsAtSave) {
    return false;
  }

  return POLL_EVERY_MS;
};
