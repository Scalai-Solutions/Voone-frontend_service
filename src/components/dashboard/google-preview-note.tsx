import { GOOGLE_PREVIEW_TEXT } from "@/lib/sandbox-ui";

/**
 * The note shown beside a pass issued in test mode while Google Wallet is still in demo mode: the
 * backend answers `googlePreview: true` and issues only the Apple pass. Nothing without the flag.
 */
export function GooglePreviewNote({ googlePreview, className }: { googlePreview?: boolean | null; className?: string }) {
  if (googlePreview !== true) return null;

  return (
    <p role="note" className={className ?? "rounded-md bg-muted/50 p-3 text-xs text-muted-foreground"}>
      {GOOGLE_PREVIEW_TEXT}
    </p>
  );
}
