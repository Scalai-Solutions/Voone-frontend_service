/**
 * A backend read that must never hold up a page: it resolves to `parse`'s result, or null when the
 * answer is not OK, the request throws, the body does not parse, or `ms` pass first. On timeout the
 * request is aborted through the signal handed to `request` (a fetch that honours it stops), and the
 * result is null even if the request ignores the signal, because the timer settles the race itself.
 * Never rejects. Uses AbortController and setTimeout rather than `AbortSignal.timeout`, so it works
 * wherever those do and the timer is cleared as soon as the read finishes.
 *
 * For the reads on the critical path of every dashboard load (billing status, test mode status),
 * which are optional decorations: a slow or hung endpoint must cost `ms`, not the page.
 */
export const readWithTimeout = async <T>(
  request: (signal: AbortSignal) => Promise<Response>,
  parse: (response: Response) => Promise<T | null>,
  ms: number,
): Promise<T | null> => {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, ms);
  });

  // The catch also keeps the losing promise from becoming an unhandled rejection after the abort.
  const read = (async () => {
    const response = await request(controller.signal);

    return response.ok ? await parse(response) : null;
  })().catch(() => null);

  try {
    return await Promise.race([read, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

/** How long the optional reads of the dashboard layout may take before they count as unavailable. */
export const LAYOUT_READ_TIMEOUT_MS = 1500;
