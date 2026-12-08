"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import type {
  AutomationCatalogEntry,
  AutomationSetting,
  NotificationSettings,
  NotificationSettingsPatch,
} from "@/lib/api-client";
import { cn } from "@/lib/utils";

import {
  parseEveryVisits,
  ratingPageDraftFrom,
  ratingPagePatch,
  ratingPageProblem,
  usesFeedbackLink,
  type RatingPageDraft,
} from "../rating-page";
import { errorText } from "../settings-api";

type Notice = { ok: boolean; text: string } | null;

const inputClass =
  "block w-full rounded-lg border border-[#d9cabd] bg-white px-3 py-2 text-sm leading-5 text-[#2d211e] outline-none transition placeholder:text-[#b3a398] focus:border-[#b8864b] focus:ring-2 focus:ring-[#b8864b]/20";

const labelClass = "block text-xs font-semibold text-[#5c4a42]";

const saveButton =
  "inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-[#d9cabd] bg-white px-4 text-sm font-semibold text-[#5c4a42] transition hover:bg-[#f7efe8] disabled:cursor-not-allowed disabled:opacity-40";

/**
 * The review request's rating page switch, with how often to ask and the clinic's form. Saved as
 * one change, which also switches the message's copy between the page's and the original, so the
 * message always carries the right link for the mode.
 */
export function RatingPageSettings({
  entry,
  clinic,
  setting,
  onSave,
}: {
  entry: AutomationCatalogEntry;
  clinic: NotificationSettings;
  setting: AutomationSetting;
  onSave: (patch: NotificationSettingsPatch) => Promise<unknown>;
}) {
  const page = entry.ratingPage;
  const router = useRouter();
  const [draft, setDraft] = React.useState<RatingPageDraft>(() =>
    ratingPageDraftFrom(entry, clinic),
  );
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<Notice>(null);
  const titleId = React.useId();
  const everyId = React.useId();
  const everyHintId = React.useId();
  const formId = React.useId();

  // Follow the saved values when they change (set during render, not in an effect).
  const savedKey = `${clinic.ratingPageEnabled}|${clinic.ratingEveryVisits}|${clinic.googleFormUrl}`;
  const [seen, setSeen] = React.useState(savedKey);

  if (seen !== savedKey) {
    setSeen(savedKey);
    setDraft(ratingPageDraftFrom(entry, clinic));
  }

  if (!page) return null;

  const wasOn = clinic.ratingPageEnabled === true;
  const patch = ratingPagePatch(entry, clinic, setting, draft);
  const problem = ratingPageProblem(entry, draft);
  const every = parseEveryVisits(draft.everyVisits, page.everyVisits);
  const swapsToPage = draft.enabled && !wasOn && !usesFeedbackLink(setting.body);
  const swapsBack =
    !draft.enabled && wasOn && (usesFeedbackLink(setting.body) || usesFeedbackLink(setting.header));

  const update = (next: Partial<RatingPageDraft>) => {
    setDraft((current) => ({ ...current, ...next }));
    setNotice(null);
  };

  const save = async () => {
    if (!patch || problem) return;

    setBusy(true);
    setNotice(null);
    try {
      await onSave(patch);
      // The dashboard menu shows Opiniones once the page is on; re-read it on the server.
      if (patch.ratingPageEnabled !== undefined) router.refresh();
      setNotice({
        ok: true,
        text:
          patch.ratingPageEnabled === true
            ? "Página de valoración activada."
            : patch.ratingPageEnabled === false
              ? "Página de valoración desactivada."
              : "Guardado.",
      });
    } catch (error) {
      setNotice({ ok: false, text: errorText(error, "No se pudo guardar.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#ead9bd] bg-[#fff8ec] p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p id={titleId} className={labelClass}>
            Página de valoración
          </p>
          <p className="mt-1 text-xs leading-5 text-[#806d63]">
            El mensaje lleva a una página donde el cliente valora su visita de 1 a 5
            estrellas.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={draft.enabled}
          aria-labelledby={titleId}
          onClick={() => update({ enabled: !draft.enabled })}
          disabled={busy}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8864b] disabled:opacity-40",
            draft.enabled ? "bg-[#2d211e]" : "bg-[#d9cabd]",
          )}
        >
          <span
            aria-hidden
            className={cn(
              "inline-block h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none",
              draft.enabled ? "translate-x-[22px]" : "translate-x-0.5",
            )}
          />
        </button>
      </div>

      <ul className="mt-3 grid gap-1 text-xs leading-5 text-[#5c4a42]">
        <li>4–5 estrellas → tu enlace de reseñas de Google</li>
        <li>1–3 estrellas → tu formulario de Google</li>
        <li>Tras valorar, no se le vuelve a preguntar</li>
      </ul>

      {draft.enabled ? (
        <div className="mt-4 grid gap-4">
          <div>
            <label htmlFor={everyId} className={labelClass}>
              {page.everyVisits.label}
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id={everyId}
                type="number"
                inputMode="numeric"
                min={page.everyVisits.min}
                max={page.everyVisits.max}
                step={1}
                value={draft.everyVisits}
                aria-invalid={every === null || undefined}
                aria-describedby={everyHintId}
                onChange={(event) => update({ everyVisits: event.target.value })}
                className={cn(
                  inputClass,
                  "w-24",
                  every === null &&
                    "border-[#e8b9b1] focus:border-[#b94135] focus:ring-[#b94135]/20",
                )}
              />
              <span className="text-sm text-[#5c4a42]">{page.everyVisits.unit}</span>
            </div>
            <p id={everyHintId} className="mt-1 text-xs text-[#806d63]">
              {every === null
                ? `Escribe un número entre ${page.everyVisits.min} y ${page.everyVisits.max}.`
                : `Se pregunta en la visita ${[1, 2, 3].map((n) => n * every).join(", ")}… hasta que valore.`}
            </p>
          </div>

          <div>
            <label htmlFor={formId} className={labelClass}>
              Enlace del formulario de Google
            </label>
            <p className="mt-1 text-xs leading-5 text-[#806d63]">
              Aquí llegan las valoraciones de 1 a 3 estrellas. En Google Forms: Enviar &gt;
              icono del enlace &gt; copiar. Debe empezar por https://
            </p>
            <input
              id={formId}
              type="url"
              inputMode="url"
              value={draft.formUrl}
              maxLength={500}
              placeholder="https://forms.gle/…"
              onChange={(event) => update({ formUrl: event.target.value })}
              className={cn(inputClass, "mt-2")}
            />
          </div>
        </div>
      ) : null}

      {swapsToPage ? (
        <p className="mt-3 text-xs leading-5 text-[#806d63]">
          Al guardar, el mensaje cambia al texto de la página de valoración. Puedes
          editarlo después.
        </p>
      ) : null}
      {swapsBack ? (
        <p className="mt-3 text-xs leading-5 text-[#806d63]">
          Al guardar, el mensaje vuelve al texto original con el enlace de Google.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={busy || !patch || Boolean(problem)}
          className={saveButton}
        >
          {busy ? "Guardando..." : "Guardar"}
        </button>
        {patch && problem ? (
          <p role="alert" className="text-xs text-[#b94135]">
            {problem}
          </p>
        ) : null}
        {notice ? (
          <p
            role={notice.ok ? "status" : "alert"}
            className={cn("text-sm", notice.ok ? "text-[#456f3f]" : "text-[#b94135]")}
          >
            {notice.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}
