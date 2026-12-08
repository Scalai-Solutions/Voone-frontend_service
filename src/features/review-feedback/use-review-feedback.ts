"use client";

import { useInfiniteQuery } from "@tanstack/react-query";

import { getReviewFeedback } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

/** The clinic's ratings from the rating page, newest first, a page at a time. */
export function useReviewFeedback(clinicId: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.reviewFeedback(clinicId),
    queryFn: ({ pageParam }) => getReviewFeedback(clinicId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}
