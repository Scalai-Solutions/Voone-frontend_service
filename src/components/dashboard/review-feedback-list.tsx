"use client";

import Link from "next/link";
import { Star } from "lucide-react";

import { EmptyState } from "@/components/shared/page-kit";
import { LuxuryLoading } from "@/components/shared/luxury-loading";
import { useReviewFeedback } from "@/features/review-feedback/use-review-feedback";
import { formatRequestDate } from "@/lib/change-request-display";
import { cn } from "@/lib/utils";

const TIME_ZONE = "Europe/Madrid";

const formatDate = (iso: string | null): string =>
  iso ? formatRequestDate(iso, TIME_ZONE) || "—" : "—";

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          aria-hidden
          strokeWidth={1.6}
          className={cn(
            "h-4 w-4",
            index < rating ? "fill-[#c8963e] text-[#c8963e]" : "fill-transparent text-[#d9cabd]",
          )}
        />
      ))}
      <span className="sr-only">{rating} de 5 estrellas</span>
    </span>
  );
}

function YesNo({ value }: { value: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-9 justify-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        value ? "bg-[#eaf5e6] text-[#3f6a38]" : "bg-[#f1e9e2] text-[#8a766b]",
      )}
    >
      {value ? "Sí" : "No"}
    </span>
  );
}

/** What the client wrote; ratings from before comments sent 1-3 stars to a form instead. */
function Comment({ text, formClicked }: { text: string | null | undefined; formClicked: boolean }) {
  if (text) {
    return (
      <p className="max-w-[420px] whitespace-pre-line break-words text-[#3e3430]">{text}</p>
    );
  }

  return (
    <span className="text-[#a59a90]">{formClicked ? "Fue al formulario" : "—"}</span>
  );
}

/**
 * Opiniones: what clients answered on the review request's rating page, newest first. Only
 * ratings that were sent are listed; opening the link without choosing stars counts for nothing.
 * 1-4 stars can leave a comment, shown here; "Google" says whether the client pressed the Google
 * button (for 5 stars, the clinic's count of Google reviews).
 */
export function ReviewFeedbackList({
  clinicId,
  canOpenMembers,
}: {
  clinicId: string;
  /** Whether the client's name links to their card (needs the members permission). */
  canOpenMembers: boolean;
}) {
  const list = useReviewFeedback(clinicId);
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section className="text-[#2e2421]">
      <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#b7874a]">
        Página de valoración
      </p>
      <h1 className="mt-2 font-serif text-5xl font-semibold tracking-[-0.03em]">Opiniones</h1>
      <p className="mt-3 max-w-2xl text-[#927e72]">
        Lo que tus clientes valoran desde el enlace del mensaje de reseña. Solo lo ve tu equipo.
        Con 1 a 4 estrellas pueden dejarte un comentario; «Google» dice si pulsaron el botón para
        dejar su reseña en Google.
      </p>

      <div className="mt-7">
        {list.isPending ? <LuxuryLoading label="Cargando opiniones" /> : null}

        {/* A failed "Cargar más" keeps the rows: it is said next to the button instead. */}
        {list.isError && !list.data ? (
          <p
            role="alert"
            className="rounded-3xl border border-[#e2d5cc] bg-white/80 px-5 py-4 text-sm font-semibold text-[#b94135]"
          >
            No se pudieron cargar las opiniones.
          </p>
        ) : null}

        {list.data && items.length === 0 ? (
          <EmptyState
            title="Todavía no hay valoraciones"
            message="Aparecen aquí cuando un cliente valora su visita desde el mensaje de reseña. Actívalo en Comunicaciones > Automáticos > Reseña en Google > Página de valoración."
            action={{ href: "/dashboard/engage?tab=automaticos", label: "Ir a Comunicaciones" }}
          />
        ) : null}

        {items.length > 0 ? (
          <div className="overflow-hidden rounded-3xl border border-[#e2d5cc] bg-white/80">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <caption className="sr-only">
                  Valoraciones de los clientes, de la más reciente a la más antigua
                </caption>
                <thead className="border-b border-[#eadfd8] text-[11px] font-bold uppercase tracking-[0.14em] text-[#a47845]">
                  <tr>
                    <th scope="col" className="px-5 py-3">
                      Cliente
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Fecha de visita
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Valoración
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Fecha de valoración
                    </th>
                    <th scope="col" className="px-5 py-3 text-center">
                      Google
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Comentario
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-b border-[#eadfd8] last:border-0">
                      <th scope="row" className="px-5 py-3.5 font-semibold">
                        {canOpenMembers ? (
                          <Link
                            href={`/dashboard/members/${encodeURIComponent(item.memberId)}`}
                            className="text-[#2e2421] underline-offset-2 hover:text-[#9b633e] hover:underline"
                          >
                            {item.memberName}
                          </Link>
                        ) : (
                          item.memberName
                        )}
                      </th>
                      <td className="px-5 py-3.5 text-[#5c4a42]">{formatDate(item.visitDate)}</td>
                      <td className="px-5 py-3.5">
                        <Stars rating={item.rating} />
                      </td>
                      <td className="px-5 py-3.5 text-[#5c4a42]">{formatDate(item.ratedAt)}</td>
                      <td className="px-5 py-3.5 text-center">
                        <YesNo value={item.googleClicked} />
                      </td>
                      <td className="px-5 py-3.5">
                        <Comment text={item.comment} formClicked={item.formClicked} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {list.hasNextPage ? (
              <div className="border-t border-[#eadfd8] p-4 text-center">
                <button
                  type="button"
                  onClick={() => void list.fetchNextPage()}
                  disabled={list.isFetchingNextPage}
                  className="rounded-full border border-[#cdb9aa] px-5 py-2 text-sm font-semibold text-[#754b36] disabled:opacity-60"
                >
                  {list.isFetchingNextPage ? "Cargando..." : "Cargar más"}
                </button>
                {list.isFetchNextPageError && !list.isFetchingNextPage ? (
                  <p role="alert" className="mt-2 text-sm font-semibold text-[#b94135]">
                    No se pudieron cargar más opiniones. Inténtalo de nuevo.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
