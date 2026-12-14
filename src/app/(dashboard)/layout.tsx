import { redirect } from "next/navigation";

import {
  ClinicDashboardShell,
  type ClinicShellNavItem,
} from "@/components/dashboard/clinic-dashboard-shell";
import { BillingBanner } from "@/components/billing/billing-banner";
import { SandboxBanner } from "@/components/sandbox/sandbox-banner";
import { SandboxModeFetchGuard } from "@/components/sandbox/sandbox-mode-fetch-guard";
import { AccessPanel } from "@/components/shared/app-shell";
import { TourProvider } from "@/features/tour/tour-provider";
import {
  PERMISSIONS,
  getCurrentSession,
  hasPermission,
  hasRole,
  type Permission,
  type Role,
} from "@/lib/auth";
import { landingPathFor } from "@/lib/role-landing";
import { changeRequestRole } from "@/lib/change-request-guard";
import { getClinicBilling } from "@/lib/billing-server";
import { getCurrentStaffClinic } from "@/lib/current-clinic";
import { showsReviewFeedback } from "@/lib/review-feedback-server";
import { sessionMode } from "@/lib/sandbox-mode";
import { getSandboxStatus } from "@/lib/sandbox-server";
import { sandboxUi } from "@/lib/sandbox-ui";

const navItems: Array<
  ClinicShellNavItem & { roles: Role[]; permission?: Permission }
> = [
  {
    href: "/dashboard/templates",
    label: "Mi centro",
    icon: "templates",
    roles: ["owner", "manager", "staff"],
    permission: PERMISSIONS.clinicEdit,
  },
  {
    href: "/dashboard/members",
    label: "Miembros",
    icon: "members",
    roles: ["owner", "manager", "staff"],
    permission: PERMISSIONS.membersManage,
  },
  {
    href: "/dashboard",
    label: "Voone",
    icon: "overview",
    roles: ["owner", "manager", "staff"],
    emblem: true,
  },
  {
    href: "/dashboard/scan",
    label: "Escanear",
    icon: "scan",
    roles: ["owner", "manager", "staff"],
    permission: PERMISSIONS.scanUse,
  },
  {
    href: "/dashboard/engage",
    label: "Comunicaciones",
    icon: "engage",
    roles: ["owner", "manager", "staff"],
    permission: PERMISSIONS.notificationsSend,
  },
];

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();

  // Voone staff belong in /admin, not behind a notice meant for clinics.
  if (session?.role === "voone_admin") {
    redirect(landingPathFor(session.role));
  }

  if (!session || !hasRole(session, ["owner", "manager", "staff"])) {
    return (
      <AccessPanel
        title="Acceso al panel"
        message="Este espacio es para equipos de clínicas. Cambia el rol en pruebas locales o inicia sesión con una cuenta de clínica."
      />
    );
  }

  // Started before the other reads and awaited after them, so it adds no wait of its own.
  // It never rejects (a failed read hides the entry).
  const ratingPageUsed = hasPermission(session, PERMISSIONS.notificationsSend)
    ? showsReviewFeedback(session)
    : Promise.resolve(false);
  const clinic = await getCurrentStaffClinic();
  // Test mode ("Modo prueba"): what it hides depends on the session alone, so the billing read is
  // skipped in a sandbox (the twin has no billing). The status is asked of the real clinic and is
  // null on any failure, which shows no menu entry and no stale line.
  const [billing, sandboxStatus] = await Promise.all([
    sandboxUi(session, null).hideBilling ? null : getClinicBilling(session.clinicId),
    getSandboxStatus(session.role),
  ]);
  const ui = sandboxUi(session, sandboxStatus);
  const showReviews = await ratingPageUsed;
  const visibleNavItems = navItems.filter(
    (item) =>
      hasRole(session, item.roles) &&
      (!item.permission || hasPermission(session, item.permission)),
  );

  return (
    // The tutorial lives above the shell so it survives page changes inside the dashboard.
    <TourProvider
      userId={session.userId}
      // Real and test-mode progress are kept apart; only the real centre reads the old key.
      scope={ui.tourScope}
      readsLegacyProgress={ui.tourReadsLegacy}
      role={session.role}
      navHrefs={visibleNavItems.map((item) => item.href)}
      // The same rules as the Mi centro page and the settings team section.
      canRequest={hasPermission(session, PERMISSIONS.clinicEdit) && changeRequestRole(session) !== null}
      // The general ticket panels, the team section and the public links are hidden in test mode.
      canTicket={hasPermission(session, PERMISSIONS.clinicEdit) && changeRequestRole(session) !== null && !ui.hideVooneTickets}
      canManageTeam={hasPermission(session, PERMISSIONS.teamManage) && !ui.hideTeam}
      hasPublicLinks={!ui.hidePublicLinks}
    >
      {/* First child, and a leaf rather than a wrapper: its layout effect installs the mode
          header on fetch before any effect of the shell or the pages (see the component). */}
      <SandboxModeFetchGuard mode={sessionMode(session)} />
      <ClinicDashboardShell
        session={session}
        clinicName={clinic.name}
        navItems={visibleNavItems}
        // Opiniones sits in the profile menu, only for clinics that switched the rating page on.
        showReviews={showReviews}
        canManageBilling={!ui.hideBilling && session.role === "owner" && billing?.enabled === true}
        canEnterSandbox={ui.showToggle}
      >
        {/* On every page, not only in test mode: the notice left by a mode-change reload must show on a real page too. */}
        <SandboxBanner sandbox={ui.showBanner} stale={sandboxStatus?.stale === true} />
        {ui.hideBilling ? null : <BillingBanner view={billing} canManage={session.role === "owner"} />}
        {children}
      </ClinicDashboardShell>
    </TourProvider>
  );
}
