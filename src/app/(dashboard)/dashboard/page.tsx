import { DashboardMotion } from "@/components/dashboard/dashboard-motion";
import { getClinicClubUrl, getClinicSignupUrl } from "@/lib/app-url";
import { type DashboardOverview } from "@/lib/api-client";
import { getCurrentSession } from "@/lib/auth";
import { getCurrentStaffClinic } from "@/lib/current-clinic";
import { fetchDashboardOverview } from "@/lib/dashboard-overview-server";
import { sandboxUi } from "@/lib/sandbox-ui";

async function getDashboardOverview(clinicId: string, fallbackMembers: number): Promise<DashboardOverview> {
  const overview = await fetchDashboardOverview(clinicId);

  // Month-scoped figures are left out when the request fails, so the page shows "—".
  return (
    overview ?? {
      activeMembers: fallbackMembers,
      pointsIssuedThisMonth: 0,
      walletAdds: 0,
      recentActivity: [],
    }
  );
}

export default async function DashboardOverviewPage() {
  const [session, clinic] = await Promise.all([getCurrentSession(), getCurrentStaffClinic()]);
  // Test mode has no public sign-up or club page: no links, no QR, no PDF.
  const linksHidden = session ? sandboxUi(session, null).hidePublicLinks : false;
  const [signupUrl, clubUrl, overview] = await Promise.all([
    linksHidden ? null : getClinicSignupUrl(clinic.id),
    linksHidden ? null : getClinicClubUrl(clinic.id),
    getDashboardOverview(clinic.id, clinic.members),
  ]);

  return (
    <DashboardMotion overview={overview} clinic={clinic} signupUrl={signupUrl} clubUrl={clubUrl} linksHidden={linksHidden} />
  );
}