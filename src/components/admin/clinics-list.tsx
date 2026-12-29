"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Building2, ListFilter, MapPin, MoreHorizontal, Search, Users } from "lucide-react";

import { EmptyState } from "@/components/shared/page-kit";
import { LuxuryLoading } from "@/components/shared/luxury-loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useInfiniteClinics } from "@/features/clinics/api/useClinics";
import { formatPaymentDate } from "@/lib/billing-prices";
import { formatCents } from "@/lib/money";

/**
 * One column template for the header and every row, so they always line up. From lg the row is a
 * grid; "Diseños" only joins from xl, because at lg (about 820px of row) the extra payment columns
 * leave no room for it. Below lg the row is stacked and shows the same figures in one muted line.
 */
const ROW_COLUMNS =
  "lg:grid-cols-[44px_minmax(150px,1.2fr)_minmax(130px,0.9fr)_90px_110px_100px_90px] lg:gap-3 xl:grid-cols-[44px_minmax(190px,1.2fr)_minmax(150px,0.9fr)_100px_110px_120px_100px_100px] xl:gap-4";

const ownerLabel = (clinic: { users: Array<{ email: string; role: string }> }) =>
  clinic.users.find((user) => user.role === "OWNER")?.email ?? clinic.users[0]?.email ?? "Sin usuario";

export function ClinicsList() {
  const [search, setSearch] = React.useState("");
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "setup">("all");
  const loadMoreRef = React.useRef<HTMLDivElement | null>(null);
  const clinics = useInfiniteClinics(search, {
    status: statusFilter === "all" ? undefined : statusFilter,
  });
  const filtered = React.useMemo(() => clinics.data?.pages.flat() ?? [], [clinics.data]);

  React.useEffect(() => {
    const node = loadMoreRef.current;

    if (!node) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && clinics.hasNextPage && !clinics.isFetchingNextPage) {
        void clinics.fetchNextPage();
      }
    });

    observer.observe(node);

    return () => observer.disconnect();
  }, [clinics]);

  if (clinics.isLoading) return <LuxuryLoading label="Cargando clínicas" />;
  if (clinics.error) return <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">No se pudieron cargar las clínicas.</div>;

  return (
    <div className="space-y-5">
      <section className="grid gap-4 lg:grid-cols-3">
        <ClinicSummary label="Clínicas activas cargadas" value={filtered.filter((clinic) => clinic.status === "active").length.toLocaleString()} details={["Resultados cargados"]} />
        <ClinicSummary label="Clínicas cargadas" value={filtered.length.toLocaleString()} details={["10 por página"]} />
        <ClinicSummary label="Miembros cargados" value={filtered.reduce((total, clinic) => total + clinic.members, 0).toLocaleString()} details={["Clínicas visibles"]} />
      </section>

      <div className="flex flex-col gap-3 border-b border-[#ded2cb] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar clínicas" className="h-11 rounded-2xl border-[#d9c9b6] bg-[#fffaf3]/86 pl-9 shadow-sm" />
        </div>
        <div className="relative flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="rounded-2xl" onClick={() => setFiltersOpen((open) => !open)}><ListFilter className="mr-2 h-4 w-4" /> Filtrar</Button>
          {filtersOpen ? (
            <div className="absolute right-0 top-12 z-20 w-72 rounded-2xl border border-[#ded1c8] bg-[#fffaf6] p-4 text-sm shadow-xl">
              <label className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#b7874a]" htmlFor="clinic-status-filter">Estado</label>
              <select id="clinic-status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className="mt-2 h-10 w-full rounded-xl border border-[#ded1c8] bg-white px-3 text-sm outline-none">
                <option value="all">Todos los estados</option>
                <option value="active">Activa</option>
                <option value="setup">Pendiente</option>
              </select>
              <button type="button" onClick={() => setStatusFilter("all")} className="mt-4 text-xs font-semibold text-[#754b36]">Quitar filtros</button>
            </div>
          ) : null}
          <Button asChild className="rounded-2xl">
            <Link href="/admin/onboarding">Iniciar alta</Link>
          </Button>
        </div>
      </div>
      {filtered.length ? (
        <div className="overflow-hidden rounded-[24px] border border-[#ded2cb] bg-white/78 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
          <div className={`hidden ${ROW_COLUMNS} items-center border-b border-[#e7ddd7] bg-[#fffaf6]/82 px-5 py-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8c7870] lg:grid`}>
            <span />
            <span>Perfil</span>
            <span>Contacto</span>
            <span>Estado</span>
            <span className="hidden xl:block">Diseños</span>
            <span>Último pago</span>
            <span>Importe</span>
            <span />
          </div>
          {filtered.map((clinic) => (
            <div key={clinic.id}>
              <Link href={`/admin/clinics/${clinic.id}`} className={`grid gap-4 border-b border-[#ede4de] px-5 py-4 text-sm transition last:border-b-0 hover:bg-[#f5efeb] ${ROW_COLUMNS} lg:items-center`}>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#201715] text-[#f1d6bd]"><Building2 className="h-4 w-4" /></span>
                <span>
                  <span className="block font-semibold text-[#2e2421]">{clinic.name}{clinic.usesDefaultLogo ? <Badge variant="secondary" className="ml-2 align-middle">Logo por defecto</Badge> : null}</span>
                  <span className="mt-1 flex items-center gap-1 text-xs text-[#8c7870]"><MapPin className="h-3 w-3" /> {clinic.addressLine} · {clinic.pincode}</span>
                </span>
                <span className="text-xs text-[#6f625d]">
                  <span className="block">{ownerLabel(clinic)}</span>
                  <span className="mt-1 block">{clinic.slug}</span>
                  <span className="mt-1 block text-[#8c7870] lg:hidden">
                    {clinic.lastPayment ? `Último pago: ${formatPaymentDate(clinic.lastPayment.paidAt)} · ${formatCents(clinic.lastPayment.amountCents)} (IVA incl.)` : "Sin pagos"}
                  </span>
                </span>
                <Badge variant={clinic.status === "active" ? "default" : "secondary"} className="w-fit capitalize">{clinic.status === "active" ? "Activa" : "Pendiente"}</Badge>
                <span className="font-semibold lg:hidden xl:block">{clinic.templates.toLocaleString()} diseños</span>
                {clinic.lastPayment ? (
                  <>
                    <span className="hidden text-xs text-[#2e2421] lg:block">{formatPaymentDate(clinic.lastPayment.paidAt)}</span>
                    <span className="hidden font-semibold tabular-nums lg:block">
                      {formatCents(clinic.lastPayment.amountCents)}
                      <span className="block text-[11px] font-normal text-[#8c7870]">IVA incl.</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="hidden text-xs text-[#8c7870] lg:block">Sin pagos</span>
                    <span className="hidden text-[#8c7870] lg:block">—</span>
                  </>
                )}
                <span className="flex items-center gap-3 text-[#8c7870]"><Users className="h-4 w-4" /> {clinic.members}<MoreHorizontal className="ml-auto h-4 w-4" /><ArrowUpRight className="h-4 w-4" /></span>
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No se encontraron clínicas" message="Prueba otra búsqueda o da de alta la siguiente clínica." action={{ href: "/admin/clinics/new", label: "Dar de alta clínica" }} />
      )}
      <div ref={loadMoreRef} className="py-4 text-center text-sm font-semibold text-[#806d63]">
        {clinics.isFetchingNextPage ? "Cargando 10 clínicas más..." : clinics.hasNextPage ? "Desplázate para ver más clínicas" : filtered.length > 0 ? "Todas las clínicas cargadas" : ""}
      </div>
    </div>
  );
}

function ClinicSummary({ label, value, details }: { label: string; value: string; details: string[] }) {
  return (
    <Card className="rounded-[8px] border-[#ded2cb] bg-white/78 shadow-[0_18px_45px_-36px_rgba(60,38,23,0.55)]">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-sm font-medium text-[#2e2421]">{label}<MoreHorizontal className="h-4 w-4 text-[#8c7870]" /></CardTitle>
      </CardHeader>
      <CardContent>
        <p className="font-serif text-4xl font-semibold tracking-tight">{value}</p>
        <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-[#8c7870]">
          {details.map((detail) => <span key={detail} className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#0f9f8f]" /> {detail}</span>)}
        </div>
      </CardContent>
    </Card>
  );
}