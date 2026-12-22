import Link from "next/link";
import { Building2, Gift, MessageSquare, PiggyBank, Star, UserPlus, UsersRound, WalletCards } from "lucide-react";

import { MetricCard } from "@/components/shared/metrics-kit";
import { PageHeader } from "@/components/shared/page-kit";
import { getAdminMetrics, type PlatformMetrics } from "@/lib/admin-api";
import { percentage } from "@/lib/member-metrics";
import { formatCents, formatCount } from "@/lib/money";

const TYPE_LABELS: Record<string, string> = {
  BIRTHDAY: "Birthday",
  BONO_REMINDER: "Inactive bono reminder",
  REVIEW_REQUEST: "Google review request",
  REFERRAL_PROMO: "Referral program push",
  BROADCAST: "Broadcast",
  SEGMENT: "Segment",
  SINGLE: "Single member",
  POINTS: "Points update",
  TIER: "Tier change",
};

const typeLabel = (type: string) => TYPE_LABELS[type] ?? type;

/**
 * Metrics: every clinic's figures added together, for Voone admins. Sandbox ("Modo prueba")
 * clinics are left out by the backend. "This month" is the Madrid calendar month.
 */
export default async function AdminMetricsPage() {
  const metrics = await getAdminMetrics().catch(() => null);

  return (
    <div className="space-y-7 text-[#2e2421]">
      <PageHeader
        eyebrow="All clinics"
        title="Metrics"
        description="Aggregated figures across every clinic: members, money, rewards, tiers, communications, referrals and reviews."
      />

      {metrics ? <MetricsBody metrics={metrics} /> : (
        <p role="alert" className="rounded-2xl border border-dashed border-[#e4d8d1] bg-[#fffaf6]/70 px-4 py-3 text-sm text-[#806d63]">
          The metrics could not be loaded. Try again in a moment.
        </p>
      )}
    </div>
  );
}

function MetricsBody({ metrics }: { metrics: PlatformMetrics }) {
  const { members, money, rewards, communications, referrals, reviews } = metrics;
  const topTypeSent = Math.max(1, ...communications.byType.map((row) => row.sent));

  return (
    <>
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={UsersRound} eyebrow="Total members" value={formatCount(members.total)} detail={`${formatCount(members.newThisMonth)} joined this month`} tone="dark" />
        <MetricCard icon={Building2} eyebrow="Clinics" value={formatCount(metrics.clinics.active)} detail={`Active, of ${formatCount(metrics.clinics.total)} in total`} />
        <MetricCard icon={WalletCards} eyebrow="With Wallet" value={formatCount(members.withWallet)} detail={`${percentage(members.withWallet, members.total)}% of members have a synced pass`} />
        <MetricCard icon={PiggyBank} eyebrow="Money spent" value={formatCents(money.spentTotalCents)} detail={`${formatCents(money.spentThisMonthCents)} this month · ${formatCents(money.averagePerMemberCents)} per member`} />
        <MetricCard icon={Gift} eyebrow="Rewards" value={formatCount(rewards.issued)} detail={`Issued · ${formatCount(rewards.redeemed)} redeemed (${formatCount(rewards.redeemedThisMonth)} this month)`} />
        <MetricCard icon={MessageSquare} eyebrow="Communications sent" value={formatCount(communications.sent)} detail={`${formatCount(communications.sentThisMonth)} this month · ${formatCount(communications.broadcasts)} broadcasts`} />
        <MetricCard icon={UserPlus} eyebrow="Referrals" value={formatCount(referrals.counted)} detail={`Counted (paid a first treatment) · ${formatCount(referrals.total)} recorded`} />
        <MetricCard icon={Star} eyebrow="5★ Google reviews" value={formatCount(reviews.fiveStarGoogleClicks)} detail={`Pressed the Google button, of ${formatCount(reviews.fiveStar)} 5-star ratings`} />
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel eyebrow="Tiers" title="People and spending per tier">
          {metrics.tiers.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="border-b border-[#eadfd8] text-[11px] font-bold uppercase tracking-[0.14em] text-[#a47845]">
                  <tr>
                    <th scope="col" className="py-2 pr-3">Tier</th>
                    <th scope="col" className="py-2 pr-3 text-right">Members</th>
                    <th scope="col" className="py-2 pr-3 text-right">Share</th>
                    <th scope="col" className="py-2 text-right">Avg. spend</th>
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
              <p className="mt-3 text-xs text-[#927e72]">Tiers are grouped by name across clinics. Average spend is what the tier&apos;s current members paid through visits, all time.</p>
            </div>
          ) : <Empty>No members yet.</Empty>}
        </Panel>

        <Panel eyebrow="Communications" title="Messages sent by type">
          {communications.byType.length ? (
            <div className="space-y-4">
              {communications.byType.map((row) => (
                <div key={row.type}>
                  <div className="flex items-center justify-between gap-4 text-sm">
                    <span className="font-semibold">{typeLabel(row.type)}</span>
                    <span className="tabular-nums text-[#806d63]">{formatCount(row.sent)} · {formatCount(row.sentThisMonth)} this month</span>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-[#eadfd8]">
                    <div className="h-full rounded-full bg-[#9c7651]" style={{ width: `${percentage(row.sent, topTypeSent)}%` }} />
                  </div>
                </div>
              ))}
              <p className="text-xs text-[#927e72]">Per-member messages that reached a card. Broadcasts go to every card of a clinic at once and are counted apart.</p>
            </div>
          ) : <Empty>No messages sent yet.</Empty>}
        </Panel>
      </div>

      <Panel eyebrow="Reviews" title="Rating page">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Fact label="Requests sent" value={formatCount(reviews.requested)} />
          <Fact label="Ratings" value={formatCount(reviews.rated)} />
          <Fact label="Average rating" value={reviews.averageRating === null ? "—" : `${reviews.averageRating.toFixed(1)} ★`} />
          <Fact label="5★ → Google" value={`${formatCount(reviews.fiveStarGoogleClicks)} / ${formatCount(reviews.fiveStar)}`} />
          <Fact label="Comments left" value={formatCount(reviews.comments)} />
        </div>
      </Panel>

      <Panel eyebrow="Breakdown" title="By clinic">
        {metrics.clinicsBreakdown.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-[#eadfd8] text-[11px] font-bold uppercase tracking-[0.14em] text-[#a47845]">
                <tr>
                  <th scope="col" className="py-2 pr-3">Clinic</th>
                  <th scope="col" className="py-2 pr-3 text-right">Members</th>
                  <th scope="col" className="py-2 pr-3 text-right">Money spent</th>
                  <th scope="col" className="py-2 pr-3 text-right">Referrals</th>
                  <th scope="col" className="py-2 pr-3 text-right">Messages sent</th>
                  <th scope="col" className="py-2 text-right">5★ Google</th>
                </tr>
              </thead>
              <tbody>
                {metrics.clinicsBreakdown.map((row) => (
                  <tr key={row.id} className="border-b border-[#eadfd8] last:border-0">
                    <th scope="row" className="py-2.5 pr-3 font-semibold">
                      <Link href={`/admin/clinics/${encodeURIComponent(row.id)}/analitica`} className="underline-offset-2 hover:text-[#9b633e] hover:underline">
                        {row.name}
                      </Link>
                      {row.isActive ? null : <span className="ml-2 text-xs font-normal text-[#a59a90]">inactive</span>}
                    </th>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatCount(row.members)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatCents(row.spentCents)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatCount(row.referrals)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatCount(row.communicationsSent)}</td>
                    <td className="py-2.5 text-right tabular-nums">{formatCount(row.fiveStarGoogleClicks)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No clinics yet.</Empty>}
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
