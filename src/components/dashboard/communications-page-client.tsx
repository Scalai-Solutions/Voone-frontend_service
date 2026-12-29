"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

import { useQuery } from "@tanstack/react-query";

import { useCurrentClinic } from "@/features/clinics/api/useCurrentClinic";
import { useStaffScope } from "@/features/members/staff-scope";
import {
  TEST_ONLY_AUDIENCE,
  audienceNotes,
  offerTestOnlyAudience,
  segmentCriteriaFor,
  testOnlyAudienceLabel,
} from "@/lib/member-kind";
import { useTestMemberCount } from "@/features/members/api/useMembers";
import { AutomationsPanel } from "@/features/notifications/components/automations-panel";
import {
  adminSettingsApi,
  staffSettingsApi,
} from "@/features/notifications/settings-api";
import { personalise, usesName } from "@/features/notifications/personalise";
import { useNotificationSettings } from "@/features/notifications/use-notification-settings";
import {
  ApiError,
  broadcastNotification,
  getAudiences,
  getNotification,
  sendSegmentNotification,
  type NotificationStatus,
} from "@/lib/api-client";
import { useUrlTab } from "@/lib/use-url-tab";
import { cn } from "@/lib/utils";

import { InsertLinkButton } from "./insert-link-button";
import { InsertNameButton } from "./insert-name-button";

const allMembersAudience = "all";
/** The auto-created segment: members holding a bono with sessions left. */
const activeBonoAudience = "activeBono";
/** "all", "activeBono", "testOnly" (test members only), or the id of a saved audience from the Audiencias tab. */
type Audience = string;
const finalNotificationStatuses = new Set<NotificationStatus>([
  "SENT",
  "PARTIAL_FAILED",
  "FAILED",
  "CANCELLED",
]);
/** The clinic an admin acts for, read on the server from the admin API. */
export interface AdminCommunicationsClinic {
  id: string;
  name: string;
  notificationsUsedThisMonth: number;
}

const NOTICE_TABS = ["manuales", "automaticos"] as const;

/**
 * The centre's communications: manual messages and automations. The clinic dashboard renders it
 * with no props, for the signed-in centre. The admin portal passes `adminClinic` inside a
 * `StaffScopeProvider` for that clinic: every call then goes through the admin proxy, and what
 * is sent goes out on the centre's behalf under the same rules (limits, marketing switch,
 * monthly count) as the centre's own sends.
 */
export function CommunicationsPageClient({
  adminClinic,
}: {
  adminClinic?: AdminCommunicationsClinic;
} = {}) {
  const scope = useStaffScope();
  const router = useRouter();
  // Inside the admin page, which has its own h1.
  const Heading = adminClinic ? "h2" : "h1";
  const currentClinic = useCurrentClinic({ enabled: !adminClinic });
  const clinic = adminClinic ?? currentClinic.data;
  // After a send the monthly count changes: the admin page reads it on the server.
  const refreshClinic = () => {
    if (adminClinic) router.refresh();
    else void currentClinic.refetch();
  };
  // The centre's saved audiences (Audiencias): what the Segmento dropdown offers beyond the
  // two automatic options, and what a send targets through its own criteria.
  const audiencesQuery = useQuery({
    queryKey: ["audiences", clinic?.id],
    enabled: Boolean(clinic?.id),
    queryFn: () => getAudiences(clinic?.id ?? "", scope.apiBase),
  });
  const savedAudiences = audiencesQuery.data ?? [];
  // The test members only offer themselves as an audience when the clinic has some.
  const testMemberCount = useTestMemberCount({ enabled: Boolean(clinic?.id) }).data ?? null;
  const offerTestOnly = offerTestOnlyAudience(testMemberCount);
  const [composeOpen, setComposeOpen] = React.useState(false);
  const [noticeTab, setNoticeTab] = useUrlTab(NOTICE_TABS, "manuales");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [audience, setAudience] = React.useState<Audience>(allMembersAudience);
  const notes = audienceNotes(audience);
  const [sendWhen, setSendWhen] = React.useState<"now" | "scheduled">("now");
  const [scheduledAt, setScheduledAt] = React.useState("");
  const [sendState, setSendState] = React.useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");
  const [sendMessage, setSendMessage] = React.useState<string | null>(null);
  const maxLength = 180;
  const inlineBodyRef = React.useRef<HTMLTextAreaElement>(null);
  const modalBodyRef = React.useRef<HTMLTextAreaElement>(null);
  // No message quota is shown anywhere: the plan does not limit how many messages a centre
  // sends, only how many it has actually sent this month.
  const manualSentThisMonth = clinic?.notificationsUsedThisMonth ?? 0;
  // The same settings the panel edits (one cache entry), for the count on the tab.
  const settingsApi = React.useMemo(
    () =>
      adminClinic
        ? adminSettingsApi(adminClinic.id)
        : staffSettingsApi(currentClinic.data?.id ?? ""),
    [adminClinic, currentClinic.data?.id],
  );
  const automationSettings = useNotificationSettings(settingsApi, {
    enabled: Boolean(clinic?.id),
  }).settings.data;
  const activeAutomationsCount = automationSettings
    ? Object.values(automationSettings.automations).filter((a) => a.enabled)
        .length
    : null;

  const selectedSchedule = () => {
    if (sendWhen === "now") return undefined;

    const date = new Date(scheduledAt);

    return Number.isNaN(date.getTime()) ? null : date;
  };

  const waitForFinalStatus = async (notificationId: string) => {
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const status = await getNotification(notificationId, scope.apiBase);

      if (finalNotificationStatuses.has(status.notification.status)) {
        return status.notification.status;
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    return "QUEUED" as NotificationStatus;
  };

  const sendCommunication = async () => {
    if (!clinic) {
      setSendState("error");
      setSendMessage("No se pudo resolver la clínica actual.");
      return;
    }

    const scheduledDate = selectedSchedule();

    if (scheduledDate === null) {
      setSendState("error");
      setSendMessage(
        "Elige una fecha y hora válidas para programar la comunicación.",
      );
      return;
    }

    setSendState("sending");
    setSendMessage(null);

    try {
      const idempotencyKey = crypto.randomUUID();
      const input = {
        header: title.trim(),
        body: body.trim(),
        notify: true,
        ...(scheduledDate ? { scheduledAt: scheduledDate.toISOString() } : {}),
      };
      // A saved audience sends through its own criteria; the two automatic options are fixed.
      // One that vanished meanwhile (deleted from Audiencias elsewhere) is caught here rather
      // than silently sent to nobody.
      let response: Awaited<ReturnType<typeof broadcastNotification>>;

      if (audience === allMembersAudience) {
        response = await broadcastNotification(
          clinic.id,
          input,
          idempotencyKey,
          scope.apiBase,
        );
      } else {
        const criteria = segmentCriteriaFor(
          audience,
          savedAudiences,
          testMemberCount,
        );

        if (!criteria) {
          throw new Error(
            "Ese segmento ya no existe. Elige otro y vuelve a enviar.",
          );
        }

        response = await sendSegmentNotification(
          clinic.id,
          { ...input, segment: criteria },
          idempotencyKey,
          scope.apiBase,
        );
      }

      if (scheduledDate) {
        setSendState("sent");
        setSendMessage(
          `Comunicación programada para ${scheduledDate.toLocaleString("es-ES")}.`,
        );
        setComposeOpen(false);
        refreshClinic();
        return;
      }

      const finalStatus = await waitForFinalStatus(response.notificationId);

      setSendState(
        finalStatus === "FAILED" || finalStatus === "CANCELLED"
          ? "error"
          : "sent",
      );
      setSendMessage(
        finalStatus === "QUEUED" || finalStatus === "PROCESSING"
          ? "Comunicación guardada y pendiente de entrega."
          : `Comunicación finalizada. Estado: ${finalStatus}.`,
      );
      setComposeOpen(false);
      refreshClinic();
    } catch (error) {
      setSendState("error");
      setSendMessage(
        error instanceof ApiError && error.detail
          ? error.detail
          : "No se pudo enviar la comunicación.",
      );
    }
  };

  return (
    <section className="text-[#2e2421]">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#b7874a]">
            {adminClinic
              ? `En nombre de ${adminClinic.name}`
              : "Comunicación con tu comunidad"}
          </p>
          <Heading className="mt-2 font-serif text-5xl font-semibold tracking-[-0.03em]">
            Comunicaciones
          </Heading>
          <p className="mt-2 text-sm text-[#927e72]">
            {adminClinic
              ? "Lo que envíes o cambies aquí se aplica al centro, con las mismas reglas que sus propios envíos."
              : "Crea mensajes claros y envíalos cuando tenga sentido para tus clientes."}
          </p>
        </div>
        <button
          data-tour="engage-compose"
          onClick={() => setComposeOpen(true)}
          className="rounded-full bg-[#b8864b] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9e6d3d]"
        >
          <Plus size={16} className="mr-1 inline" /> Mandar nueva comunicación
        </button>
      </div>

      <div data-tour="engage-stats" className="mt-7 grid max-w-[940px] gap-4 md:grid-cols-2">
        <div className="rounded-3xl bg-[#2d211e] p-5 text-white">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#dcb17b]">
            Mensajes manuales
          </p>
          <p className="mt-3 font-serif text-4xl font-semibold">
            {clinic ? manualSentThisMonth : "..."}
          </p>
          <p className="mt-2 text-xs text-[#c9b7ad]">
            {adminClinic
              ? "Enviados este mes por el centro y por Voone"
              : "Enviados este mes · tu plan no limita los envíos"}
          </p>
        </div>
        <div className="rounded-3xl border border-[#e2d5cc] bg-white/75 p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#b7874a]">
            Automatizaciones activas
          </p>
          <p className="mt-3 font-serif text-4xl font-semibold">
            {activeAutomationsCount ?? "..."}
            <span className="font-sans text-sm font-normal text-[#927e72]">
              {" "}
              de{" "}
              {automationSettings
                ? Object.keys(automationSettings.automations).length
                : "…"}
            </span>
          </p>
          <p className="mt-2 text-sm text-[#927e72]">
            {adminClinic
              ? "Los cambios se aplican al centro al momento"
              : "Las mismas que configuraste durante el alta"}
          </p>
        </div>
      </div>

      {sendMessage ? (
        <div
          className={cn(
            "mt-4 max-w-[940px] rounded-2xl px-4 py-3 text-sm font-semibold",
            sendState === "error"
              ? "border border-[#d86d5e]/40 bg-[#fff7f5] text-[#8f3f35]"
              : "border border-[#86b37e]/40 bg-[#f3fbf1] text-[#456f3f]",
          )}
          role="status"
        >
          {sendMessage}
        </div>
      ) : null}

      <div data-tour="engage-tabs" className="mt-6 flex gap-1 overflow-x-auto rounded-2xl border border-[#e2d5cc] bg-white/60 p-1 no-scrollbar">
        <button
          onClick={() => setNoticeTab("manuales")}
          className={cn(
            "shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold",
            noticeTab === "manuales"
              ? "bg-[#2d211e] text-white"
              : "text-[#806d63]",
          )}
        >
          Mensajes manuales
        </button>
        <button
          onClick={() => setNoticeTab("automaticos")}
          className={cn(
            "shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold",
            noticeTab === "automaticos"
              ? "bg-[#2d211e] text-white"
              : "text-[#806d63]",
          )}
        >
          Automáticos{" "}
          <span className="ml-1 text-xs opacity-70">
            {activeAutomationsCount ?? "…"} activas
          </span>
        </button>
      </div>

      <div className="mt-4 flex flex-col lg:flex-row">
        <div data-tour="engage-panel" className="min-w-0 flex-1 rounded-3xl border border-[#e2d5cc] bg-white/80 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#b7874a]">
                {noticeTab === "manuales"
                  ? "Mensaje manual"
                  : "Mensajes automáticos"}
              </p>
              <h2 className="mt-2 font-serif text-2xl font-semibold">
                {noticeTab === "manuales"
                  ? "Crea una comunicación"
                  : "Automatizaciones de tu plan"}
              </h2>
            </div>
            <span className="rounded-full bg-[#f1e3d6] px-3 py-1 text-xs font-semibold text-[#805637]">
              {noticeTab === "manuales"
                ? "Sin límite de envíos"
                : "Se envían solas"}
            </span>
          </div>

          <div key={noticeTab} className="content-in">
            {noticeTab === "manuales" ? (
              <>
                <label className="mt-5 block text-sm font-semibold">
                  Título del mensaje
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={60}
                    placeholder="Título del mensaje"
                    className="mt-2 w-full rounded-xl border border-[#ded1c8] bg-white px-3 py-3 font-normal outline-none focus:border-[#b8864b]"
                  />
                  <span className="mt-1 block text-xs font-normal text-[#927e72]">
                    Se muestra como título en Google Wallet y como primera parte
                    del aviso en Apple Wallet.
                  </span>
                </label>
                <label className="mt-4 block text-sm font-semibold">
                  Texto del mensaje
                  <textarea
                    ref={inlineBodyRef}
                    value={body}
                    onChange={(event) =>
                      setBody(event.target.value.slice(0, maxLength))
                    }
                    rows={4}
                    placeholder="Escribe el contenido del mensaje"
                    className="mt-2 w-full resize-none rounded-xl border border-[#ded1c8] bg-white px-3 py-3 font-normal outline-none focus:border-[#b8864b]"
                  />
                  <span className="mt-1 block text-right text-xs text-[#927e72]">
                    {body.length}/{maxLength}
                  </span>
                </label>
                <div data-tour="engage-personalise" className="flex flex-wrap items-start gap-2">
                  <InsertNameButton
                    fieldRef={inlineBodyRef}
                    value={body}
                    maxLength={maxLength}
                    onChange={setBody}
                  />
                  <InsertLinkButton
                    fieldRef={inlineBodyRef}
                    value={body}
                    maxLength={maxLength}
                    onChange={setBody}
                  />
                </div>
                <button
                  data-tour="engage-configure"
                  onClick={() => setComposeOpen(true)}
                  className="mt-3 rounded-full bg-[#b8864b] px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Configurar envío
                </button>
              </>
            ) : clinic ? (
              <div className="mt-5">
                <p className="mb-4 text-sm leading-6 text-[#927e72]">
                  Mensajes que se envían solos. Edita el texto, añade datos del
                  cliente con los botones y comprueba cómo se verá en el iPhone
                  antes de guardar.
                </p>
                <AutomationsPanel api={settingsApi} clinicName={clinic.name} />
              </div>
            ) : null}
          </div>
        </div>
        {/* The preview slides away on the automatic tab so the panel can take the full width. */}
        <div
          inert={noticeTab !== "manuales"}
          aria-hidden={noticeTab !== "manuales"}
          className={cn(
            "overflow-hidden transition-[max-height,width,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none lg:max-h-none lg:shrink-0",
            noticeTab === "manuales"
              ? "max-h-[1400px] opacity-100 lg:w-[380px]"
              : "max-h-0 opacity-0 lg:w-0",
          )}
        >
          <div className="pt-5 lg:w-[380px] lg:pl-5 lg:pt-0">
            <Preview title={title} body={body} clinicName={clinic?.name} />
          </div>
        </div>
      </div>

      {composeOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#1d1513]/70 p-5 pt-[128px] backdrop-blur-sm md:pt-[144px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compose-title"
        >
          <div className="grid w-full max-w-4xl gap-5 rounded-3xl bg-[#fffaf6] p-6 shadow-2xl lg:grid-cols-[1fr_300px]">
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#b7874a]">
                    Nueva comunicación
                  </p>
                  <h2
                    id="compose-title"
                    className="mt-2 font-serif text-3xl font-semibold"
                  >
                    Editar envío
                  </h2>
                </div>
                <button
                  onClick={() => setComposeOpen(false)}
                  aria-label="Cerrar"
                >
                  <X />
                </button>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Segmento
                  <select
                    value={audience}
                    onChange={(event) =>
                      setAudience(event.target.value as Audience)
                    }
                    className="mt-2 w-full rounded-xl border border-[#ded1c8] bg-white py-3 pl-3 pr-10 font-normal"
                  >
                    <option value={allMembersAudience}>
                      Todos los miembros activos
                    </option>
                    <option value={activeBonoAudience}>
                      Miembros con bono activo
                    </option>
                    {savedAudiences.map((saved) => (
                      <option key={saved.id} value={saved.id}>
                        {saved.name} · {saved.memberCount} personas
                      </option>
                    ))}
                    {/* Kept listed while chosen, so the select never shows another audience than a send would target; the send refuses once the test members are gone. */}
                    {offerTestOnly || audience === TEST_ONLY_AUDIENCE ? (
                      <option value={TEST_ONLY_AUDIENCE}>
                        {testOnlyAudienceLabel(testMemberCount)}
                      </option>
                    ) : null}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Cuándo
                  <select
                    value={sendWhen}
                    onChange={(event) =>
                      setSendWhen(event.target.value as "now" | "scheduled")
                    }
                    className="mt-2 w-full rounded-xl border border-[#ded1c8] bg-white py-3 pl-3 pr-10 font-normal"
                  >
                    <option value="now">Ahora</option>
                    <option value="scheduled">Programar fecha y hora</option>
                  </select>
                </label>
                {notes.underSelect ? (
                  <p className="text-xs leading-5 text-[#806d63] sm:col-span-2">
                    {notes.underSelect}
                  </p>
                ) : null}
              </div>
              {sendWhen === "scheduled" ? (
                <label className="mt-4 block text-sm font-semibold">
                  Fecha y hora de envío
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(event) => setScheduledAt(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-[#ded1c8] bg-white px-3 py-3 font-normal"
                  />
                </label>
              ) : null}
              <label className="mt-4 block text-sm font-semibold">
                Título del mensaje
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={60}
                  placeholder="Título del mensaje"
                  className="mt-2 w-full rounded-xl border border-[#ded1c8] bg-white px-3 py-3 font-normal"
                />
                <span className="mt-1 block text-xs font-normal text-[#927e72]">
                  Se muestra como título en Google Wallet y como primera parte
                  del aviso en Apple Wallet.
                </span>
              </label>
              <label className="mt-4 block text-sm font-semibold">
                Texto del mensaje
                <textarea
                  ref={modalBodyRef}
                  value={body}
                  onChange={(event) =>
                    setBody(event.target.value.slice(0, maxLength))
                  }
                  rows={5}
                  placeholder="Escribe el contenido del mensaje"
                  className="mt-2 w-full resize-none rounded-xl border border-[#ded1c8] bg-white px-3 py-3 font-normal"
                />
                <span className="mt-1 block text-right text-xs text-[#927e72]">
                  {body.length}/{maxLength}
                </span>
              </label>
              <div className="flex flex-wrap items-start gap-2">
                <InsertNameButton
                  fieldRef={modalBodyRef}
                  value={body}
                  maxLength={maxLength}
                  onChange={setBody}
                />
                <InsertLinkButton
                  fieldRef={modalBodyRef}
                  value={body}
                  maxLength={maxLength}
                  onChange={setBody}
                />
              </div>
              {notes.general ? (
                <p className="mt-3 text-xs leading-5 text-[#806d63]">
                  {notes.general}
                </p>
              ) : null}
              {audience === allMembersAudience && usesName(title, body) ? (
                <p className="mt-3 rounded-xl bg-[#fff8ec] p-3 text-xs leading-5 text-[#806d63]">
                  Como el mensaje lleva el nombre, se enviará a cada cliente por
                  separado y tanto Apple Wallet como Google Wallet lo mostrarán.
                  Solo lo recibirán los clientes que aceptaron recibir
                  comunicaciones.
                </p>
              ) : null}
              <button
                onClick={() => void sendCommunication()}
                disabled={
                  sendState === "sending" ||
                  !title.trim() ||
                  !body.trim() ||
                  (sendWhen === "scheduled" && !scheduledAt)
                }
                className="mt-4 w-full rounded-full bg-[#b8864b] py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {sendState === "sending"
                  ? "Enviando..."
                  : sendWhen === "now"
                    ? "Enviar ahora"
                    : "Programar comunicación"}
              </button>
            </div>
            <Preview
              title={title}
              body={body}
              clinicName={clinic?.name}
              compact
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}

const noopSubscribe = () => () => {};

/** Same abbreviations the backend uses for the Apple card line. */
const spanishMonthAbbreviations = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sept",
  "oct",
  "nov",
  "dic",
];
const madridDayMonthFormat = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "numeric",
});

/** Today in Europe/Madrid as "d MMM" (e.g. "27 oct", "5 sept"). */
function formatMadridDayMonth(date: Date) {
  const parts = madridDayMonthFormat.formatToParts(date);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);

  return `${day} ${spanishMonthAbbreviations[month - 1]}`;
}

/** Today's label; "hoy" while server-rendering. */
function useTodayLabel() {
  return React.useSyncExternalStore(
    noopSubscribe,
    () => formatMadridDayMonth(new Date()),
    () => "hoy",
  );
}

function Preview({
  title,
  body,
  clinicName,
  compact = false,
}: {
  title: string;
  body: string;
  clinicName?: string;
  compact?: boolean;
}) {
  const today = useTodayLabel();
  const placeholderTitle = "Título del mensaje";
  const placeholderBody = "El contenido aparecerá aquí mientras escribes.";
  // The preview greets an example client; real messages use each client's own first name.
  const exampleName = "Lucía";
  const shownTitle = title.trim()
    ? personalise(title, exampleName)
    : placeholderTitle;
  const shownBody = body.trim()
    ? personalise(body, exampleName)
    : placeholderBody;

  return (
    <div
      role="group"
      aria-label="Vista previa del mensaje"
      className={cn(
        "min-w-0 rounded-3xl bg-[#2d211e] p-5 text-white",
        !compact && "min-h-[300px]",
      )}
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#dcb17b]">
        Vista previa
      </p>

      <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-[#c9b7ad]">
        Google Wallet
      </p>
      <div
        aria-hidden="true"
        className="mt-2 rounded-2xl bg-[#f8f0ea] p-4 text-[#2e2421]"
      >
        <p className="break-words font-semibold">{shownTitle}</p>
        <p className="mt-2 break-words text-sm leading-5 text-[#806e66]">
          {shownBody}
        </p>
      </div>

      <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#c9b7ad]">
        Apple Wallet
      </p>
      <div
        aria-hidden="true"
        className="mt-2 rounded-2xl bg-white/15 p-3 text-white backdrop-blur"
      >
        <div className="flex items-center justify-between gap-2 text-[11px] text-white/70">
          <span className="min-w-0 truncate font-semibold uppercase tracking-[0.08em]">
            {clinicName || "Tu centro"}
          </span>
          <span className="shrink-0">ahora</span>
        </div>
        <p className="mt-1 truncate text-sm leading-5">
          {today} · {shownTitle}: {shownBody}
        </p>
      </div>
      <p className="mt-2 text-xs text-[#c9b7ad]">
        Apple muestra una sola línea de texto.
      </p>
    </div>
  );
}
