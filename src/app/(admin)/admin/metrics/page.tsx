import Link from "next/link";
import { AlertTriangle, Banknote, Building2, Gift, HandCoins, MessageSquare, PiggyBank, Star, UserPlus, UsersRound, WalletCards } from "lucide-react";

import { MetricCard } from "@/components/shared/metrics-kit";
import { PageHeader } from "@/components/shared/page-kit";
import { getAdminMetrics, type PlatformMetrics } from "@/lib/admin-api";
import { formatPaymentDate } from "@/lib/billing-prices";
import { percentage } from "@/lib/member-metrics";
import { formatCents, formatCount } from "@/lib/money";

const TYPE_LABELS: Record<string, string> = {
  BIRTHDAY: "Cumpleaños",
  BONO_REMINDER: "Recordatorio de bonos",
  REVIEW_REQUEST: "Reseña en Google",
  REFERRAL_PROMO: "Programa de referidos",
  REWARD_EXPIRING: "Premio a punto de caducar",
  BROADCAST: "Envío a todos",
  SEGMENT: "Envío a un segmento",
  SINGLE: "Mensaje individual",
  POINTS: "Actualización de puntos",
  TIER: "Cambio de nivel",
};

const typeLabel = (type: string) => TYPE_LABELS[type] ?? type;

/**
 * Métricas: every clinic's figures added together, for Voone admins (copy in Spanish). Sandbox ("Modo prueba")
 * clinics are left out by the backend. "This month" is the Madrid calendar month.
 */
export default async function AdminMetricsPage() {
  const metrics = await getAdminMetrics().catch(() => null);

  return (
    <div className="space-y-7 text-[#2e2421]">
      <PageHeader
        eyebrow="Todos los centros"
        title="Métricas"
        description="Cifras agregadas de todos los centros: miembros, dinero, premios, niveles, comunicaciones, referidos y reseñas."
      />

      {metrics ? <MetricsBody metrics={metrics} /> : (
        <p role="alert" className="rounded-2xl border border-dashed border-[#e4d8d1] bg-[#fffaf6]/70 px-4 py-3 text-sm text-[#806d63]">
          No se pudieron cargar las métricas. Inténtalo de nuevo en un momento.
        </p>
      )}
    </div>
  );
}

function MetricsBody({ metrics }: { metrics: PlatformMetrics }) {
  const { members, money, rewards, communications, referrals, reviews, revenue } = metrics;
  const topTypeSent = Math.max(1, ...communications.byType.map((row) => row.sent));

  return (
    <>
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={UsersRound} eyebrow="Miembros totales" value={formatCount(members.total)} detail={`${formatCount(members.newThisMonth)} nuevos este mes`} tone="dark" />
        <MetricCard icon={Building2} eyebrow="Centros" value={formatCount(metrics.clinics.active)} detail={`Activos, de ${formatCount(metrics.clinics.total)} en total`} />
        <MetricCard icon={WalletCards} eyebrow="Con Wallet" value={formatCount(members.withWallet)} detail={`El ${percentage(members.withWallet, members.total)}% de los miembros tiene la tarjeta en Wallet`} />
        <MetricCard icon={PiggyBank} eyebrow="Dinero gastado" value={formatCents(money.spentTotalCents)} detail={`${formatCents(money.spentThisMonthCents)} este mes · ${formatCents(money.averagePerMemberCents)} por miembro`} />
        <MetricCard icon={Gift} eyebrow="Premios" value={formatCount(rewards.issued)} detail={`Entregados · ${formatCount(rewards.redeemed)} canjeados (${formatCount(rewards.redeemedThisMonth)} este mes)`} />
        <MetricCard icon={MessageSquare} eyebrow="Comunicaciones enviadas" value={formatCount(communications.sent)} detail={`${formatCount(communications.sentThisMonth)} este mes · ${formatCount(communications.broadcasts)} envíos a todos`} />
        <MetricCard icon={UserPlus} eyebrow="Referidos" value={formatCount(referrals.counted)} detail={`Ya pagaron su primer tratamiento · ${formatCount(referrals.total)} registrados`} />
        <MetricCard icon={Star} eyebrow="Reseñas 5★ en Google" value={formatCount(reviews.fiveStarGoogleClicks)} detail={`Pulsaron el botón de Google, de ${formatCount(reviews.fiveStar)} valoraciones de 5 estrellas`} />
      </section>

      {revenue ? (
        <Panel eyebrow="Ingresos" title="Lo que cobra Voone a los centros">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard icon={Banknote} eyebrow="Cobrado este mes" value={formatCents(revenue.collectedThisMonthCents)} detail="Sin IVA" />
            <MetricCard icon={HandCoins} eyebrow="Cobrado en total" value={formatCents(revenue.collectedTotalCents)} detail="Sin IVA" />
            <MetricCard icon={Building2} eyebrow="Centros que pagan" value={formatCount(revenue.payingClinics)} detail={`${formatCount(revenue.payingClinics)} de ${formatCount(metrics.clinics.total)} centros`} />
            <MetricCard icon={AlertTriangle} eyebrow="Con pago fallido" value={formatCount(revenue.pastDueClinics)} detail="Su último cobro no se pudo realizar" />
          </div>
        </Panel>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel eyebrow="Niveles" title="Personas y gasto por nivel">
          {metrics.tiers.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="border-b border-[#eadfd8] text-[11px] font-bold uppercase tracking-[0.14em] text-[#a47845]">
                  <tr>
                    <th scope="col" className="py-2 pr-3">Nivel</th>
                    <th scope="col" className="py-2 pr-3 text-right">Miembros</th>
                    <th scope="col" className="py-2 pr-3 text-right">Porcentaje</th>
                    <th scope="col" className="py-2 text-right">Gasto medio</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.tiers.map((row) => (
                    <tr key={row.tier} className="border-b border-[#eadfd8] last:border-0">
                      <th scope="row" className="py-2.5 pr-3 font-semibold">{row.tier}</th>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{formatCount(row.members)}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-[#806d63]">{percentage(row.members, members.total)}%</td>
                      <td className="py-2.5 text-right tabular-nums">{formatCents(row.averageSpentCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-[#927e72]">Los niveles se agrupan por nombre entre centros. El gasto medio es lo que han pagado en visitas, desde siempre, los miembros que están hoy en ese nivel.</p>
            </div>
          ) : <Empty>Todavía no hay miembros.</Empty>}
        </Panel>

        <Panel eyebrow="Comunicaciones" title="Mensajes enviados por tipo">
          {communications.byType.length ? (
            <div className="space-y-4">
              {communications.byType.map((row) => (
                <div key={row.type}>
                  <div className="flex items-center justify-between gap-4 text-sm">
                    <span className="font-semibold">{typeLabel(row.type)}</span>
                    <span className="tabular-nums text-[#806d63]">{formatCount(row.sent)} · {formatCount(row.sentThisMonth)} este mes</span>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-[#eadfd8]">
                    <div className="h-full rounded-full bg-[#9c7651]" style={{ width: `${percentage(row.sent, topTypeSent)}%` }} />
                  </div>
                </div>
              ))}
              <p className="text-xs text-[#927e72]">Mensajes individuales que llegaron a la tarjeta del cliente. Los envíos a todos llegan a la vez a todas las tarjetas de un centro y se cuentan aparte.</p>
            </div>
          ) : <Empty>Todavía no se ha enviado ningún mensaje.</Empty>}
        </Panel>
      </div>

      <Panel eyebrow="Reseñas" title="Página de valoración">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Fact label="Solicitudes enviadas" value={formatCount(reviews.requested)} />
          <Fact label="Valoraciones" value={formatCount(reviews.rated)} />
          <Fact label="Valoración media" value={reviews.averageRating === null ? "—" : `${reviews.averageRating.toFixed(1).replace(".", ",")} ★`} />
          <Fact label="5★ → Google" value={`${formatCount(reviews.fiveStarGoogleClicks)} / ${formatCount(reviews.fiveStar)}`} />
          <Fact label="Comentarios recibidos" value={formatCount(reviews.comments)} />
        </div>
      </Panel>

      <Panel eyebrow="Desglose" title="Por centro">
        {metrics.clinicsBreakdown.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-[#eadfd8] text-[11px] font-bold uppercase tracking-[0.14em] text-[#a47845]">
                <tr>
                  <th scope="col" className="py-2 pr-3">Centro</th>
                  <th scope="col" className="py-2 pr-3 text-right">Miembros</th>
                  <th scope="col" className="py-2 pr-3 text-right">Dinero gastado</th>
                  <th scope="col" className="py-2 pr-3 text-right">Referidos</th>
                  <th scope="col" className="py-2 pr-3 text-right">Mensajes enviados</th>
                  <th scope="col" className={`py-2 text-right${revenue ? " pr-3" : ""}`}>5★ en Google</th>
                  {revenue ? <th scope="col" className="py-2 pr-3 text-right">Último pago</th> : null}
                  {revenue ? <th scope="col" className="py-2 text-right">Cobrado</th> : null}
                </tr>
              </thead>
              <tbody>
                {metrics.clinicsBreakdown.map((row) => (
                  <tr key={row.id} className="border-b border-[#eadfd8] last:border-0">
                    <th scope="row" className="py-2.5 pr-3 font-semibold">
                      <Link href={`/admin/clinics/${encodeURIComponent(row.id)}/analitica`} className="underline-offset-2 hover:text-[#9b633e] hover:underline">
                        {row.name}
                      </Link>
                      {row.isActive ? null : <span className="ml-2 text-xs font-normal text-[#a59a90]">inactivo</span>}
                    </th>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatCount(row.members)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatCents(row.spentCents)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatCount(row.referrals)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatCount(row.communicationsSent)}</td>
                    <td className={`py-2.5 text-right tabular-nums${revenue ? " pr-3" : ""}`}>{formatCount(row.fiveStarGoogleClicks)}</td>
                    {revenue ? <td className="py-2.5 pr-3 text-right tabular-nums text-[#806d63]">{row.lastPaymentAt ? formatPaymentDate(row.lastPaymentAt) : "Sin pagos"}</td> : null}
                    {revenue ? <td className="py-2.5 text-right tabular-nums">{formatCents(row.collectedTotalCents ?? 0)}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
            {revenue ? <p className="mt-3 text-xs text-[#927e72]">Cobrado es lo que ha pagado cada centro desde siempre, sin IVA.</p> : null}
          </div>
        ) : <Empty>Todavía no hay centros.</Empty>}
      </Panel>
    </>
  );
}

function Panel({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-[#e2d5cc] bg-white/80 p-5">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#b7874a]">{eyebrow}</p>
      <h2 className="mt-2 font-serif text-2xl font-semibold">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <p className="rounded-2xl border border-[#eadfd8] bg-[#fffaf6] px-4 py-3">
      <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#a47845]">{label}</span>
      <span className="mt-1 block text-lg font-semibold tabular-nums">{value}</span>
    </p>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-[#e4d8d1] bg-[#fffaf6]/70 px-4 py-3 text-sm text-[#806d63]">{children}</p>;
}
