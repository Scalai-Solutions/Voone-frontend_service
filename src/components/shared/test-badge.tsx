import { FlaskConical } from "lucide-react";

import { cn } from "@/lib/utils";

/** The "Test" tag shown next to a test member's name wherever the member appears. */
export function TestBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-[#ede8fb] px-2 py-0.5 align-middle text-[11px] font-bold uppercase tracking-wide text-[#5b3fd1] ring-1 ring-[#5b3fd1]/25",
        className,
      )}
    >
      <FlaskConical aria-hidden="true" className="h-3 w-3" />
      Test
    </span>
  );
}
