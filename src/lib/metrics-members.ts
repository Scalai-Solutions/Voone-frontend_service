import type { Member } from "./api-client.ts";

/**
 * The members the metrics pages (the clinic's own and the admin's per-clinic analytics) break
 * down by tier, Wallet and age. Test members never count in a figure, so the backend is asked for
 * `kind=real` (its list default is `all`, with the testers, newest first, on top), and the total
 * comes from its X-Real-Count header rather than from how many rows were read. Pure: the fetch is
 * passed in, so it is unit-tested with a fake; the pages pass their own authenticated fetch.
 */

/** The backend's largest page. */
export const METRICS_PAGE_SIZE = 200;

/** A bound on the loop (10,000 members), whatever the backend answers. */
const MAX_PAGES = 50;

type Get = (path: string) => Promise<Response>;

export class MetricsMembersError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly detail?: string;

  constructor(message: string, status: number, code?: string, detail?: string) {
    super(message);
    this.name = "MetricsMembersError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export type MetricsMembers = {
  /** Real members read, page after page. */
  members: Member[];
  /** X-Real-Count: the clinic's real members; null when the backend did not send a count. */
  realCount: number | null;
};

const readCount = (response: Response): number | null => {
  const header = response.headers.get("X-Real-Count");
  const count = header === null ? Number.NaN : Number(header);

  return Number.isInteger(count) && count >= 0 ? count : null;
};

export async function fetchMetricsMembers(clinicSlug: string, get: Get): Promise<MetricsMembers> {
  // By id: the list can shift between pages (a sign-up mid-read), and a repeat must count once.
  const members = new Map<string, Member>();
  let realCount: number | null = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = new URLSearchParams({
      kind: "real",
      limit: String(METRICS_PAGE_SIZE),
      offset: String(page * METRICS_PAGE_SIZE),
    });
    const response = await get(`/v1/clinics/${encodeURIComponent(clinicSlug)}/members?${query}`);

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;

      throw new MetricsMembersError(
        `Voone staff request failed: ${response.status}`,
        response.status,
        body?.code,
        body?.message,
      );
    }

    const rows = (await response.json()) as Member[];

    realCount = readCount(response) ?? realCount;
    for (const row of rows) members.set(row.id, row);

    if (rows.length < METRICS_PAGE_SIZE) break;
  }

  // The backend already answered real members only; a test member would still be dropped here.
  return { members: [...members.values()].filter((member) => member.isTest !== true), realCount };
}
