import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ApiError, getRatingPage, type RatingPageData } from "@/lib/api-client";

import { RatingFlow } from "./rating-flow";

/**
 * The review request's rating page: the link in a member's wallet message. The member picks
 * 1-5 stars and is sent on to the clinic's Google reviews (4-5) or the clinic's own form (1-3).
 *
 * Public by design, like /alta: outside the (dashboard)/(admin) route groups, and src/proxy.ts
 * only matches /dashboard and /admin. The token in the address is the only key, so the page is
 * never indexed and never passes its address on to Google or the form as a referrer.
 */
export const metadata: Metadata = {
  title: "Tu opinión",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** What the backend's links look like; anything else is not looked up at all. */
const TOKEN = /^[A-Za-z0-9_-]{12}$/;

const loadPage = async (token: string): Promise<RatingPageData> => {
  if (!TOKEN.test(token)) notFound();

  try {
    return await getRatingPage(token);
  } catch (error) {
    // Only a 404 means a bad link. Anything else (the API down, a 500) is ours, and goes to the
    // error page, which offers a retry instead of telling the client their link is broken.
    if (error instanceof ApiError && error.status === 404) notFound();

    throw error;
  }
};

export default async function RatingPage({ params }: PageProps<"/opina/[token]">) {
  const { token } = await params;
  const { clinic, outcome } = await loadPage(token);

  return (
    <main className="min-h-dvh bg-[#f5efe7] text-[#22201e]">
      <section className="relative isolate mx-auto flex min-h-dvh w-full max-w-[430px] flex-col overflow-hidden px-6 pb-10 pt-12">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_6%,rgba(226,202,170,0.3),transparent_26%),linear-gradient(180deg,#fbfaf7_0%,#f5efe7_48%,#f4eee6_100%)]" />
        <div className="pointer-events-none absolute left-[-40px] top-[330px] h-[420px] w-[92px] rounded-full bg-[#efe3d4] blur-2xl" />
        <div className="pointer-events-none absolute right-[-56px] top-[300px] h-[480px] w-[108px] rounded-full bg-[#d8c7b5] opacity-70 blur-2xl" />

        <header className="text-center">
          {clinic.logoUrl ? (
            // A remote logo of any shape, shown as uploaded; next/image needs known hosts.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={clinic.logoUrl}
              alt={clinic.name}
              className="mx-auto h-16 w-auto max-w-[200px] object-contain"
            />
          ) : (
            <p className="font-serif text-[1.55rem] font-semibold uppercase leading-tight tracking-[0.09em] text-[#26231f]">
              {clinic.name}
            </p>
          )}
          {clinic.logoUrl ? (
            <p className="mt-4 text-[0.6rem] font-semibold uppercase tracking-[0.24em] text-[#8f877e]">
              {clinic.name}
            </p>
          ) : null}
        </header>

        <RatingFlow token={token} clinic={clinic} initialOutcome={outcome} />
      </section>
    </main>
  );
}
