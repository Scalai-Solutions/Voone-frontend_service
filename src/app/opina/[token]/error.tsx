"use client";

/**
 * The rating page could not be loaded for a reason other than a bad link: the API unreachable,
 * or a 500. Distinct from not-found.tsx on purpose: the client's link is fine, so they are asked
 * to try again rather than told it is broken.
 */
export default function RatingPageError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#f5efe7] px-6 text-center text-[#22201e]">
      <p className="voone-kicker">Voone</p>
      <h1 className="mt-3 font-serif text-2xl">No hemos podido cargar esta página</h1>
      <p className="mt-3 max-w-sm text-sm text-[#7d746b]">
        Es un problema nuestro, no de tu enlace. Vuelve a intentarlo en un momento.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-6 inline-flex h-11 items-center rounded-full bg-[#2d211e] px-6 text-sm font-semibold text-white transition hover:bg-[#44332e]"
      >
        Reintentar
      </button>
    </main>
  );
}
