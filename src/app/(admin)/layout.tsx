import { redirect } from "next/navigation";

import { AccessPanel, AppShell, type ShellNavItem } from "@/components/shared/app-shell";
import { getCurrentSession, hasRole } from "@/lib/auth";
import { landingPathFor } from "@/lib/role-landing";

const navItems: ShellNavItem[] = [
  { href: "/admin", label: "Dashboard", icon: "overview" },
  { href: "/admin/metrics", label: "Métricas", icon: "metrics" },
  { href: "/admin/clinics", label: "Clinics", icon: "clinics" },
  { href: "/admin/templates", label: "Design library", icon: "templates" },
  { href: "/admin/onboarding", label: "Onboarding", icon: "onboarding" },
  { href: "/admin/wallet", label: "Wallet Integration", icon: "wallet" },
  { href: "/admin/notifications", label: "Communications", icon: "notifications" },
  { href: "/admin/customer-care", label: "Customer Care", icon: "care" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();

  // Signed in as a clinic account: send them to their own panel instead of a dead-end notice.
  if (session && !hasRole(session, ["voone_admin"])) {
    redirect(landingPathFor(session.role));
  }

  if (!session) {
    return <AccessPanel title="Acceso de administración" message="Esta zona es para soporte interno de Voone. Cambia a administrador de Voone en pruebas locales para verla." />;
  }

  return (
    <AppShell homeHref="/admin" navItems={navItems}>
      {children}
    </AppShell>
  );
}