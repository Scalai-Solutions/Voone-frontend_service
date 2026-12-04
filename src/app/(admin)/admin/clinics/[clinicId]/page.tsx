import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, BarChart3, Building2, Gift, Mail, MapPin, MessageSquare, Sparkles, Target, Users, WalletCards } from "lucide-react";

import { ClinicAccountActions, ClinicCredentialsActions } from "@/components/admin/clinic-account-actions";
import { ClinicBillingPanel } from "@/components/admin/clinic-billing-panel";
import { ClinicLinkQrCard } from "@/components/admin/clinic-link-qr-card";
import { BillingStep } from "@/components/admin/clinic-setup-flow";
import { billingDraftFrom } from "@/components/billing/billing-fields";
import { CopyLinkRow } from "@/components/admin/copy-link-row";
import { TreatmentsPreview } from "@/components/admin/treatments-preview";
import { PageHeader } from "@/components/shared/page-kit";
import { WalletStatusBadges } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAdminClinic, getAdminClinicOpenRequests, getAdminClinicPrograms } from "@/lib/admin-api";
import { getClinicClubUrl, getClinicSignupUrl } from "@/lib/app-url";
import { getAdminClinicBilling } from "@/lib/billing-server";
import { clinicLinkNotices } from "@/lib/clinic-link-notices";
import { ApiError, type MilestoneRewardsInput } from "@/lib/api-client";

const ownerLabel = (clinic: Awaited<ReturnType<typeof getAdminClinic>>) =>
  clinic.users.find((user) => user.role === "OWNER")?.email ?? clinic.users[0]?.email ?? "Sin usuario";

export default async function ClinicDetailPage({ params }: PageProps<"/admin/clinics/[clinicId]">) {
  const { clinicId } = await params;
  const clinic = await getAdminClinic(clinicId).catch((error) => {
    if (error instanceof ApiError && error.status === 404) {
      redirect("/admin/clinics");
    }

    throw error;
  });
  const [programs, openRequests, billing] = await Promise.all([getAdminClinicPrograms(clinic.id), getAdminClinicOpenRequests(clinic.id), getAdminClinicBilling(clinic.id)]);
  const activeProgram = programs.find((program) => program.status === "ACTIVO");
  const draftProgram = programs.find((program) => program.status === "BORRADOR");
  const programActionLabel = activeProgram ? "Ver programa activo" : draftProgram ? "Continuar programa" : "Configurar programa";
  const template = clinic.template;
  const [shortSignupUrl, signupUrl, clubUrl] = await Promise.all([
    getClinicSignupUrl(clinic.slug),
    // The same links as the posters printed from the clinic's own dashboard, keyed by its UUID.
    getClinicSignupUrl(clinic.id),
    getClinicClubUrl(clinic.id),
  ]);
  const linkNotices = clinicLinkNotices(clinic.isActive, programs);
  // Real progress, not a guess: each item is a fact about the centre (founders' E2E item 17).
  const credentials = clinic.onboardingCredentials;
  const progressItems = [
    true, // owner and center details exist
    Boolean(template),
    (clinic.treatments ?? []).length > 0 || Boolean(activeProgram),
    Boolean(activeProgram),
    Boolean(credentials?.hasPassword || credentials?.sentAt),
    clinic.isActive,
  ];
  const progressPercent = Math.round((progressItems.filter(Boolean).length / progressItems.length) * 100);
  const tierRewards = Array.isArray(template?.tierRewards) ? template.tierRewards : [];
  const milestoneRewards = template?.milestoneRewards;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Perfil del centro" title={clinic.name} description={`${clinic.addressLine} · ${clinic.pincode}`} action={template ? { href: `/admin/clinics/${clinic.id}/card`, label: "Abrir diseñador" } : { href: "/admin/onboarding/new", label: "Crear plantilla" }} />

      <section className="grid gap-4 xl:grid-cols-[0.92fr_1.08fr]">
        <div className="relative overflow-hidden rounded-[30px] bg-[#211918] p-6 text-[#fff8f2] shadow-[0_20px_60px_rgba(67,42,30,0.14)]">
          <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(circle_at_58%_46%,rgba(154,111,82,0.36),transparent_34%),linear-gradient(90deg,transparent,rgba(117,82,65,0.34))]" />
          <div className="relative">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f1d6bd] text-[#402d26]"><Building2 className="h-6 w-6" /></span>
            <h2 className="mt-6 max-w-md font-serif text-5xl font-semibold leading-[0.98] tracking-[-0.03em]">{clinic.name}</h2>
            <p className="mt-5 flex items-center gap-2 text-sm text-[#c9bbb3]"><MapPin className="h-4 w-4" /> {clinic.addressLine} · {clinic.pincode}</p>
            {clinic.usesDefaultLogo ? <Badge variant="secondary" className="mt-4 w-fit">Logo por defecto</Badge> : null}
            <div className="mt-7 grid gap-3">
              <DarkMetric icon={Users} label="Miembros" value={clinic.members.toLocaleString()} />
            </div>
          </div>
        </div>

        <div className="rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a47845]">Estado operativo</p>
              <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Estado del centro</h2>
            </div>
            <span className="rounded-full bg-[#f1e2d6] px-3 py-1 text-xs font-semibold text-[#6f4d3f]">{clinic.status === "active" ? "Activo" : clinic.isActive ? "En configuración" : "Borrador, no publicado"}</span>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <InfoRow icon={Mail} label="Correo del titular" value={ownerLabel(clinic)} />
            <InfoRow icon={Sparkles} label="Plantilla de wallet" value={clinic.template?.programName ?? "Sin tarjeta creada"} />
            <CopyLinkRow label="Enlace corto de alta" value={shortSignupUrl} />
          </div>
          <div className="mt-5 rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold">Progreso de activación</p>
                <p className="mt-1 text-xs text-[#8c7870]">Centro, tarjeta, tratamientos, programa, cuenta y activación</p>
              </div>
              <span className="text-sm font-semibold">{progressPercent}%</span>
            </div>
            <span className="mt-3 block h-2 rounded-full bg-[#eadfd8]"><span className="block h-full rounded-full bg-[#b98a4f]" style={{ width: `${progressPercent}%` }} /></span>
            {!clinic.isActive ? <Button asChild className="mt-4 w-full rounded-xl"><Link href={`/admin/clinics/${encodeURIComponent(clinic.id)}/setup`}>Continuar configuración <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button> : null}
          </div>
        </div>
      </section>

      <section id="enlaces" className="scroll-mt-6 space-y-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a47845]">Enlaces públicos</p>
          <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Enlaces y códigos QR</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#806d63]">Para preparar folletos y material de marketing del centro: copia el enlace o descarga el código QR como imagen (PNG) o como hoja lista para imprimir (PDF).</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <ClinicLinkQrCard target="signup" title="Registro de clientes" url={signupUrl} notice={linkNotices.signup} />
          <ClinicLinkQrCard target="club" title="Catálogo de premios" url={clubUrl} notice={linkNotices.club} />
        </div>
      </section>

      <section className="space-y-4">
        <div className="rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a47845]">Diseños de plantilla</p>
              <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Plantilla seleccionada</h2>
            </div>
            {template ? <Button asChild variant="outline" className="rounded-full"><Link href={`/admin/clinics/${clinic.id}/card`}>Abrir diseñador <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button> : null}
          </div>
          {template ? (
            <div className="mt-5 grid gap-4 rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 p-4 md:grid-cols-[180px_1fr]">
              <div className="rounded-2xl p-4 text-[#2e2421]" style={{ backgroundColor: template.hexBackgroundColor }}>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] opacity-70">VOONE PASS</p>
                <p className="mt-8 font-serif text-2xl font-semibold leading-tight">{template.programName}</p>
                <p className="mt-8 text-xs">{template.pointsLabel} · {template.tierLabel}</p>
              </div>
              <div>
                <p className="text-xl font-semibold">{template.programName}</p>
                <p className="mt-2 text-sm leading-6 text-[#806d63]">{template.benefitsText}</p>
                <div className="mt-4"><WalletStatusBadges statuses={template.walletStatus} /></div>
                <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  <SmallFact label="Estado" value={template.status} />
                  <SmallFact label="Sitio web" value={template.websiteUrl ?? "Sin definir"} />
                  <SmallFact label="Reservas" value={template.appointmentUrl ?? "Sin definir"} />
                  <SmallFact label="Información de la tarjeta" value={template.infoText} />
                </div>
              </div>
            </div>
          ) : <p className="mt-5 rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 p-4 text-sm text-[#806d63]">Este centro aún no tiene plantilla seleccionada.</p>}
        </div>

        <ClinicCredentialsActions clinicId={clinic.id} email={clinic.onboardingCredentials?.email} setupUrl={clinic.onboardingCredentials?.setupUrl} setupTokenExpiresAt={clinic.onboardingCredentials?.setupTokenExpiresAt} generatedAt={clinic.onboardingCredentials?.generatedAt} sentAt={clinic.onboardingCredentials?.sentAt} hasPassword={clinic.onboardingCredentials?.hasPassword} />
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f1e2d6] text-[#704f40]"><BarChart3 className="h-4 w-4" /></span>
            <div>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">Analítica del centro</h2>
              <p className="mt-1 max-w-xl text-sm text-[#806d63]">Métricas de miembros, puntos, ingresos y canjes, y los enlaces de registro y del catálogo de premios con sus códigos QR.</p>
            </div>
          </div>
          <Button asChild variant="outline" className="rounded-full"><Link href={`/admin/clinics/${encodeURIComponent(clinic.id)}/analitica`}>Ver analítica <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f1e2d6] text-[#704f40]"><Gift className="h-4 w-4" /></span>
            <div>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">Programa de fidelización</h2>
              <p className="mt-1 max-w-xl text-sm text-[#806d63]">{activeProgram ? `La versión ${activeProgram.version} está activa para visitas, tratamientos y premios.` : "Sube la lista de precios, responde seis preguntas y revisa los niveles y premios que propone el motor."}</p>
            </div>
          </div>
          <Button asChild className="rounded-full"><Link href={`/admin/clinics/${encodeURIComponent(clinic.id)}/program`}>{programActionLabel} <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f1e2d6] text-[#704f40]"><Mail className="h-4 w-4" /></span>
            <div>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">Comunicaciones</h2>
              <p className="mt-1 max-w-xl text-sm text-[#806d63]">Edita los mensajes automáticos del centro (su texto y cuándo se envían) y manda mensajes manuales en su nombre. Los envíos pasados están en la pestaña «Informe de envíos».</p>
            </div>
          </div>
          <Button asChild variant="outline" className="rounded-full"><Link href={`/admin/notifications/${encodeURIComponent(clinic.id)}?tab=ajustes`}>Editar comunicaciones <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f1e2d6] text-[#704f40]"><WalletCards className="h-4 w-4" /></span>
            <div>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">Servicios</h2>
              <p className="mt-1 max-w-xl text-sm text-[#806d63]">Añade, edita o elimina los tratamientos y bonos del centro. Los titulares solo pueden solicitar cambios.</p>
            </div>
          </div>
          <Button asChild variant="outline" className="rounded-full"><Link href={`/admin/clinics/${encodeURIComponent(clinic.id)}/services`}>Editar servicios <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f1e2d6] text-[#704f40]"><Users className="h-4 w-4" /></span>
            <div>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">Miembros</h2>
              <p className="mt-1 max-w-xl text-sm text-[#806d63]">{clinic.isActive ? `${clinic.members.toLocaleString()} miembros. Fichas, puntos, visitas, premios y bonos, como en el panel del centro.` : "Disponible cuando el centro esté activo."}</p>
            </div>
          </div>
          <Button asChild variant="outline" className="rounded-full"><Link href={`/admin/clinics/${encodeURIComponent(clinic.id)}/members`}>Ver miembros <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f1e2d6] text-[#704f40]"><MessageSquare className="h-4 w-4" /></span>
            <div>
              <h2 className="font-serif text-2xl font-semibold tracking-tight">Solicitudes</h2>
              <p className="mt-1 max-w-xl text-sm text-[#806d63]">{openRequests === null ? "Solicitudes de cambio que el centro ha enviado a Voone." : openRequests.count === 0 ? "No hay solicitudes de cambio abiertas." : `${openRequests.count}${openRequests.more ? "+" : ""} abiertas o en curso.`}</p>
            </div>
          </div>
          <Button asChild variant="outline" className="rounded-full"><Link href={`/admin/clinics/${encodeURIComponent(clinic.id)}/requests`}>Ver solicitudes <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
        </div>
        <ClinicBillingPanel clinicId={clinic.id} view={billing} hasLiveProgramme={Boolean(activeProgram)} />
        <BillingStep clinicId={clinic.id} initial={billingDraftFrom(clinic)} />
        <SetupPanel icon={WalletCards} title="Tratamientos" description="Catálogo de tratamientos del panel del centro y configuración de puntos.">
          <TreatmentsPreview treatments={clinic.treatments ?? []} />
        </SetupPanel>
        <SetupPanel icon={Gift} title="Premios por nivel" description="Niveles de premio creados durante la configuración.">
          {tierRewards.length > 0 ? tierRewards.map((tier, index) => <SetupRow key={`${tier.name}-${index}`} name={tier.name} detail={tier.rewardText || "Sin texto de premio"} value="Nivel" />) : <EmptySetupRow label="No hay premios por nivel guardados" />}
        </SetupPanel>
        <SetupPanel icon={Target} title="Premios por hito" description="Reglas de conversión y del próximo hito.">
          {milestoneRewards ? <MilestoneSummary milestone={milestoneRewards} /> : <EmptySetupRow label="No hay reglas de hitos guardadas" />}
        </SetupPanel>
        <SetupPanel icon={Building2} title="Información del centro" description="Datos del negocio que se muestran en el panel del centro.">
          <SetupRow name="Nombre comercial" detail={clinic.name} value="Centro" />
          <SetupRow name="Dirección" detail={`${clinic.addressLine} · ${clinic.pincode}`} value="Ubicación" />
          <SetupRow name="Titular" detail={ownerLabel(clinic)} value="Contacto" />
        </SetupPanel>
      </section>

      <ClinicAccountActions clinicId={clinic.id} isActive={clinic.isActive} />
    </div>
  );
}

function SmallFact({ label, value }: { label: string; value: string }) {
  return <p className="rounded-xl bg-white/70 px-3 py-2"><span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#a47845]">{label}</span><span className="mt-1 block text-xs text-[#4d3b35]">{value}</span></p>;
}

function SetupPanel({ icon: Icon, title, description, children }: { icon: React.ComponentType<{ className?: string }>; title: string; description: string; children: React.ReactNode }) {
  return <div className="rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl"><div className="flex items-start gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f1e2d6] text-[#704f40]"><Icon className="h-4 w-4" /></span><div><h2 className="font-serif text-2xl font-semibold tracking-tight">{title}</h2><p className="mt-1 text-sm text-[#806d63]">{description}</p></div></div><div className="mt-5 space-y-3">{children}</div></div>;
}

function SetupRow({ name, detail, value }: { name: string; detail: string; value: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 px-4 py-3"><div><p className="font-semibold">{name}</p><p className="mt-1 text-xs text-[#806d63]">{detail}</p></div><span className="rounded-full bg-[#f1e3d6] px-3 py-1 text-xs font-semibold text-[#805637]">{value}</span></div>;
}

function EmptySetupRow({ label }: { label: string }) {
  return <p className="rounded-2xl border border-dashed border-[#e4d8d1] bg-[#fffaf6]/70 px-4 py-3 text-sm text-[#806d63]">{label}</p>;
}

function MilestoneSummary({ milestone }: { milestone: MilestoneRewardsInput }) {
  return <div className="grid gap-3 sm:grid-cols-2"><SetupRow name="Hitos" detail="Número total de hitos" value={milestone.milestoneCount.toLocaleString()} /><SetupRow name="Próximo hito" detail="Puntos necesarios para el próximo hito" value={`${milestone.pointsToNextMilestone.toLocaleString()} puntos`} /><SetupRow name="Conversión de precio" detail={`${milestone.priceAmount} € de gasto`} value={`${milestone.pointsAwarded} puntos`} /></div>;
}

function DarkMetric({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-4">
      <Icon className="h-4 w-4 text-[#d6a979]" />
      <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#bca99d]">{label}</p>
      <p className="mt-2 font-serif text-3xl font-semibold text-[#fff7f0]">{value}</p>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 p-4">
      <Icon className="h-4 w-4 text-[#a47845]" />
      <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#a47845]">{label}</p>
      <p className="mt-1 text-sm font-semibold">{value}</p>
    </div>
  );
}