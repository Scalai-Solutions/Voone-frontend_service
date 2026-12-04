import { ManageBillingButton } from "@/components/billing/manage-billing-button";
import { bannerCopy, type BillingStatusView } from "@/lib/billing";

/**
 * The strip at the top of the dashboard when a payment needs attention. Nothing when all is well,
 * when billing is off, or when the status could not be read. Only the owner gets the button that
 * opens the customer portal; everyone else is told who to ask.
 */
export function BillingBanner({ view, canManage }: { view: BillingStatusView | null; canManage: boolean }) {
  const copy = view ? bannerCopy(view) : null;

  if (!copy) return null;

  const danger = copy.tone === "danger";

  return (
    <section
      role="status"
      className={`mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border px-5 py-4 ${
        danger ? "border-[#e4b8ad] bg-[#fbe9e4] text-[#7a3a2e]" : "border-[#e8d3a8] bg-[#fdf3dc] text-[#6b4f1d]"
      }`}
    >
      <div className="min-w-0 max-w-3xl">
        <h2 className="font-semibold">{copy.title}</h2>
        <p className="mt-1 text-sm">{copy.body}</p>
        {canManage ? null : <p className="mt-1 text-xs opacity-80">Pídele a la persona propietaria del centro que lo regularice.</p>}
      </div>
      {canManage ? <ManageBillingButton /> : null}
    </section>
  );
}
