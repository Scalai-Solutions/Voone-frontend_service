import {
  ClinicDashboardShell,
  type ClinicShellNavItem,
} from "@/components/dashboard/clinic-dashboard-shell";
import { BillingBanner } from "@/components/billing/billing-banner";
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
import { changeRequestRole } from "@/lib/change-request-guard";
import { getClinicBilling } from "@/lib/billing-server";
import { getCurrentStaffClinic } from "@/lib/current-clinic";
import { showsReviewFeedback } from "@/lib/review-feedback-server";

const navItems: Array<
  ClinicShellNavItem & {
    roles: Role[];
    permission?: Permission;
    /** Shown only to clinics that switched the review request's rating page on. */
    ratingPageOnly?: true;
  }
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
  {
    href: "/dashboard/opiniones",
    label: "Opiniones",
    icon: "reviews",
    roles: ["owner", "manager", "staff"],
    permission: PERMISSIONS.notificationsSend,
    ratingPageOnly: true,
  },
];

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();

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
  const billing = await getClinicBilling(session.clinicId);
  const showReviews = await ratingPageUsed;
  const visibleNavItems = navItems.filter(
    (item) =>
      hasRole(session, item.roles) &&
      (!item.permission || hasPermission(session, item.permission)) &&
      (!item.ratingPageOnly || showReviews),
  );

  return (
    // The tutorial lives above the shell so it survives page changes inside the dashboard.
    <TourProvider
      userId={session.userId}
      role={session.role}
      navHrefs={visibleNavItems.map((item) => item.href)}
      // The same rules as the Mi centro page and the settings team section.
      canRequest={hasPermission(session, PERMISSIONS.clinicEdit) && changeRequestRole(session) !== null}
      canManageTeam={hasPermission(session, PERMISSIONS.teamManage)}
    >
      <ClinicDashboardShell
        session={session}
        clinicName={clinic.name}
        navItems={visibleNavItems}
      >
        <BillingBanner view={billing} canManage={session.role === "owner"} />
        {children}
      </ClinicDashboardShell>
    </TourProvider>
  );
}
