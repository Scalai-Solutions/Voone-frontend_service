import { keepPreviousData, useQuery, type QueryClient } from "@tanstack/react-query";

import { scopedKey, useStaffScope } from "@/features/members/staff-scope";
import {
  getMembers,
  getMembersPage,
  getMemberTiers,
  type Member,
  type MemberKind,
  type MemberListParams,
} from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

/** Members per page on the members screen. */
export const MEMBERS_PAGE_SIZE = 10;

/** The backend's largest page, used when every matching member is needed (CSV export). */
const EXPORT_BATCH = 200;

/**
 * Everything on screen that is derived from the members, refreshed after one is added or deleted:
 * the lists, the admin's list, saved audiences (their counts), bono plans, the template refresh
 * status and the programme recalibration figures. Test members count in none of the last four,
 * but the screens hold them by key, so a change of members refetches them rather than guessing.
 */
export function invalidateMemberFigures(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.members() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.adminMembers() });
  void queryClient.invalidateQueries({ queryKey: ["audiences"] });
  void queryClient.invalidateQueries({ queryKey: queryKeys.bonoPlans() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.templateRefreshStatus() });
  void queryClient.invalidateQueries({
    predicate: ({ queryKey }) => queryKey[0] === "onboarding" && queryKey[2] === "recalibration",
  });
}

export function useMembers(options?: { initialData?: Member[] }) {
  return useQuery({
    queryKey: queryKeys.members(),
    // Everyone, testers included and tagged: the scan screen finds a member to record a visit for.
    queryFn: () => getMembers({ kind: "all", limit: 200, offset: 0 }),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    ...options,
  });
}

/**
 * One numbered page of the members screen (1-based), with the total matching the same search,
 * tier and kind (Todos, Reales, Test; Todos when not given), so the screen can say how many pages
 * there are. `kind` is part of the cache key and goes to the backend as a parameter.
 */
export function usePagedMembers(filters: {
  search: string;
  tier?: string;
  page: number;
  kind?: MemberKind;
}) {
  const query = filters.search.trim();
  const tier = filters.tier || undefined;
  const kind = filters.kind ?? "all";
  const scope = useStaffScope();

  return useQuery({
    queryKey: scopedKey(
      [...queryKeys.members(), "page", query, tier ?? "", filters.page, kind],
      scope,
    ),
    queryFn: () =>
      getMembersPage(
        {
          q: query || undefined,
          tier,
          kind,
          limit: MEMBERS_PAGE_SIZE,
          offset: (filters.page - 1) * MEMBERS_PAGE_SIZE,
        },
        scope.apiBase,
      ),
    // The previous page stays on screen while the next one loads, so the table does not flash.
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

/**
 * How many test members the clinic has (the X-Test-Count of a one-row `kind=test` page), or null
 * until known. Lives under the members key, so adding or deleting a member refreshes it.
 */
export function useTestMemberCount(options: { enabled?: boolean } = {}) {
  const scope = useStaffScope();

  return useQuery({
    queryKey: scopedKey([...queryKeys.members(), "test-count"], scope),
    queryFn: () => getMembersPage({ kind: "test", limit: 1, offset: 0 }, scope.apiBase),
    select: (page) => page.testCount,
    enabled: options.enabled ?? true,
    staleTime: 0,
  });
}

/**
 * The tiers of the members the screen shows (`kind`, Todos when not given), with a count each,
 * for the tier filter. The clinic's member total is not their sum: it is the real count the list
 * answers in X-Real-Count.
 */
export function useMemberTiers(kind: MemberKind = "all") {
  const scope = useStaffScope();

  return useQuery({
    queryKey: scopedKey([...queryKeys.members(), "tiers", kind], scope),
    queryFn: () => getMemberTiers(scope.apiBase, kind),
    staleTime: 0,
  });
}

/** Every member matching the search, tier and kind, page by page, for an export. */
export async function fetchAllMembers(
  filters: Pick<MemberListParams, "q" | "tier" | "kind">,
  apiBase?: string,
): Promise<Member[]> {
  const all: Member[] = [];

  for (let offset = 0; ; offset += EXPORT_BATCH) {
    const page = await getMembers({ ...filters, limit: EXPORT_BATCH, offset }, apiBase);

    all.push(...page);

    if (page.length < EXPORT_BATCH) return all;
  }
}
