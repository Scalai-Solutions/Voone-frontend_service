import {
  ClinicDashboardShell,
  type ClinicShellNavItem,
} from "@/components/dashboard/clinic-dashboard-shell";
import { BillingBanner } from "@/components/billing/billing-banner";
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
import { changeRequestRole } from "@/lib/change-request-guard";
import { getClinicBilling } from "@/lib/billing-server";
import { getCurrentStaffClinic } from "@/lib/current-clinic";
import { sessionMode } from "@/lib/sandbox-mode";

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

  if (!session || !hasRole(session, ["owner", "manager", "staff"])) {
    return (
      <AccessPanel
        title="Acceso al panel"
        message="Este espacio es para equipos de clínicas. Cambia el rol en pruebas locales o inicia sesión con una cuenta de clínica."
      />
    );
  }

  const clinic = await getCurrentStaffClinic();
  const billing = await getClinicBilling(session.clinicId);
  const visibleNavItems = navItems.filter(
    (item) =>
      hasRole(session, item.roles) &&
      (!item.permission || hasPermission(session, item.permission)),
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
      {/* First child, and a leaf rather than a wrapper: its layout effect installs the mode
          header on fetch before any effect of the shell or the pages (see the component). */}
      <SandboxModeFetchGuard mode={sessionMode(session)} />
      <ClinicDashboardShell
        session={session}
        clinicName={clinic.name}
        navItems={visibleNavItems}
        canManageBilling={session.role === "owner" && billing?.enabled === true}
      >
        <BillingBanner view={billing} canManage={session.role === "owner"} />
        {children}
      </ClinicDashboardShell>
    </TourProvider>
  );
}
