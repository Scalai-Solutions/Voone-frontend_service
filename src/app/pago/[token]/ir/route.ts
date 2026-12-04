import { ApiError, getBillingCheckoutUrl } from "@/lib/api-client";

/**
 * Opens the Stripe checkout for a payment link and sends the browser there. A GET that does work,
 * so the page links to it with a plain anchor that nothing prefetches. Any failure goes back to the
 * payment page with a short reason, never a stack or a backend message.
 */
export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const url = new URL(request.url);
  const interval = url.searchParams.get("periodo") === "year" ? "year" : "month";
  const back = (aviso: string) =>
    Response.redirect(new URL(`/pago/${encodeURIComponent(token)}?aviso=${aviso}`, url), 303);

  try {
    const { url: checkout } = await getBillingCheckoutUrl(token, interval);

    return Response.redirect(checkout, 303);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return back("invalid");
    if (error instanceof ApiError && error.status === 409) return back("paid");

    return back("failed");
  }
}
