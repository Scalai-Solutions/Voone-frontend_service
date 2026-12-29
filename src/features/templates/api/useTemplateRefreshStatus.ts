import { useQuery } from "@tanstack/react-query";

import { getTemplateRefreshStatus } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { nextRefreshPoll, type RefreshPolling } from "@/lib/template-refresh";

export type { RefreshPolling };

export function useTemplateRefreshStatus(options: { enabled: boolean; polling?: RefreshPolling | null }) {
  const polling = options.polling ?? null;

  return useQuery({
    queryKey: queryKeys.templateRefreshStatus(),
    queryFn: getTemplateRefreshStatus,
    enabled: options.enabled,
    refetchInterval: (query) => nextRefreshPoll(polling, query.state.data, Date.now()),
  });
}
