/**
 * What the admin screen does for a programme the tier algorithm built (the backend's `generator`
 * is "v2"). Its shape is the algorithm's, so the controls that would change that shape are withheld;
 * what is left is choosing the gift at each reward, and filling the steps that have none yet.
 */

/** An older backend sends no generator at all, which is the old engine. */
export const isNewGenerator = (program: { generator?: string }): boolean =>
  program.generator === "v2";

/** A reward step with no gift chosen yet: nothing is issued at it, and the programme cannot go live. */
export const isPending = (
  program: { pendingMilestones?: number[] },
  milestone: number,
): boolean => program.pendingMilestones?.includes(milestone) ?? false;

/** The question is asked only when the programme about to be made is the new generator's. */
export const asksFirstMilestone = (
  estimates: { generator?: string } | undefined,
): boolean => estimates?.generator === "v2";

/** The two distances, in visits, the backend accepts for the first Bronce reward. */
export const FIRST_MILESTONE_CHOICES: ReadonlyArray<{
  value: 1 | 1.25;
  label: string;
}> = [
  { value: 1, label: "A 1 visita" },
  { value: 1.25, label: "A 1,25 visitas" },
];

export const DEFAULT_FIRST_MILESTONE = 1.25;
