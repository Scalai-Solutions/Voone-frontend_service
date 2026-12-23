"use client";

import * as React from "react";
import { Star } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import {
  COMMENT_SENT_COPY,
  GOOGLE_ACTION,
  GOOGLE_QUIET_ACTION,
  MAX_COMMENT_LENGTH,
  STAR_COUNT,
  resultCopy,
  resultKind,
  starAt,
  starForKey,
  starLabel,
} from "@/features/review-feedback/rating-flow";
import {
  ApiError,
  recordRatingClick,
  submitRating,
  submitRatingComment,
  type RatingOutcome,
} from "@/lib/api-client";
import { cn } from "@/lib/utils";

type Phase =
  | { kind: "rate"; error: string | null }
  | { kind: "saving"; rating: number }
  /** `fresh`: reached by rating on this page (not by opening a rated link), so it is announced. */
  | { kind: "result"; outcome: RatingOutcome; fresh: boolean };

const SAVE_ERROR = "No hemos podido guardar tu valoración. Inténtalo de nuevo.";
const LINK_ERROR = "Este enlace no es válido.";
const COMMENT_ERROR = "No hemos podido enviar tu comentario. Inténtalo de nuevo.";

/** A tap that saves also fires a click; one within this window is the same tap. */
const SAME_TAP_MS = 800;

/** How far above or below the stars a finger may lift and still save the star under it. */
const LIFT_SLACK_PX = 48;

const primaryButton =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#2d211e] px-6 text-[0.95rem] font-semibold text-white shadow-[0_14px_30px_-18px_rgba(45,33,30,0.9)] transition hover:bg-[#44332e] focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#c5a26e]";

const textButton =
  "inline-flex min-h-10 items-center justify-center rounded-full px-3 text-sm font-semibold text-[#8a766b] underline-offset-4 transition hover:text-[#2d211e] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c5a26e]";

/**
 * The rating page's card: the stars, then what they lead to. Lifting the finger saves the stars
 * (so a client who closes the page right after is still counted). 1-4 stars get a comment box,
 * kept in Voone for the clinic, with a quiet link to Google; 5 stars get a prominent button to
 * the clinic's Google reviews. The page never moves on by itself. Opening it alone saves nothing.
 */
export function RatingFlow({
  token,
  initialOutcome,
}: {
  token: string;
  initialOutcome: RatingOutcome | null;
}) {
  const reduce = useReducedMotion() ?? false;
  const [phase, setPhase] = React.useState<Phase>(() =>
    initialOutcome
      ? { kind: "result", outcome: initialOutcome, fresh: false }
      : { kind: "rate", error: null },
  );
  const [selected, setSelected] = React.useState(initialOutcome?.rating ?? 0);
  // Set once the client goes back from the result to change their stars: focus follows them.
  const [changing, setChanging] = React.useState(false);
  const saving = React.useRef(false);

  const commit = async (rating: number) => {
    if (saving.current) return;

    saving.current = true;
    setSelected(rating);
    setPhase({ kind: "saving", rating });

    try {
      const outcome = await submitRating(token, rating);

      setPhase({ kind: "result", outcome, fresh: true });
    } catch (error) {
      setPhase({
        kind: "rate",
        error: error instanceof ApiError && error.status === 404 ? LINK_ERROR : SAVE_ERROR,
      });
    } finally {
      saving.current = false;
    }
  };

  const recordGoogle = () => recordRatingClick(token, "google");
  const saveComment = (text: string) => submitRatingComment(token, text);

  const step = phase.kind === "result" ? "result" : "rate";

  return (
    <div className="relative mt-10 rounded-[32px] border border-[#eee5da] bg-[#fffbf7]/90 px-6 pb-7 pt-9 shadow-[0_28px_70px_rgba(55,42,32,0.12)] backdrop-blur-xl">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, y: reduce ? 0 : 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduce ? 0 : -6 }}
          transition={{ duration: reduce ? 0.12 : 0.28, ease: "easeOut" }}
        >
          {phase.kind === "result" ? (
            <ResultStep
              outcome={phase.outcome}
              announce={phase.fresh}
              onGoogle={recordGoogle}
              onSaveComment={saveComment}
              onChange={() => {
                setChanging(true);
                setPhase({ kind: "rate", error: null });
              }}
            />
          ) : (
            <RateStep
              selected={selected}
              saving={phase.kind === "saving"}
              error={phase.kind === "rate" ? phase.error : null}
              autoFocus={changing}
              onPreview={setSelected}
              onCommit={commit}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function RateStep({
  selected,
  saving,
  error,
  autoFocus,
  onPreview,
  onCommit,
}: {
  selected: number;
  saving: boolean;
  error: string | null;
  autoFocus: boolean;
  onPreview: (stars: number) => void;
  onCommit: (stars: number) => void;
}) {
  const [dragging, setDragging] = React.useState(false);
  const instructionsId = React.useId();

  const hint = saving
    ? "Guardando tu valoración…"
    : dragging
      ? `${starLabel(selected)} · suelta para enviar`
      : selected > 0
        ? starLabel(selected)
        : "Desliza o toca una estrella";

  return (
    <div className="text-center">
      <h1 className="font-serif text-[2.05rem] font-semibold leading-[1.02] tracking-[-0.04em] text-[#24211f]">
        ¿Qué tal ha sido tu visita?
      </h1>
      <p className="mx-auto mt-3 max-w-[280px] text-[0.9rem] leading-6 text-[#7d746b]">
        Tu opinión es importante para nosotros
      </p>

      <p id={instructionsId} className="sr-only">
        Usa las flechas para elegir y pulsa Intro para enviar.
      </p>
      <StarPicker
        value={selected}
        disabled={saving}
        autoFocus={autoFocus}
        describedBy={instructionsId}
        onPreview={onPreview}
        onCommit={onCommit}
        onDraggingChange={setDragging}
      />

      <p
        aria-live="polite"
        className={cn(
          "mt-4 min-h-6 text-sm font-semibold",
          saving ? "text-[#8b8379]" : "text-[#5c4a42]",
        )}
      >
        {hint}
      </p>

      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-[#b94135]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Five stars to slide a finger across or tap. Lifting the finger saves the star under it. The
 * stars are a radio group, so keyboards (arrows, then Enter or Space) and screen readers work too.
 */
function StarPicker({
  value,
  disabled,
  autoFocus,
  describedBy,
  onPreview,
  onCommit,
  onDraggingChange,
}: {
  value: number;
  disabled: boolean;
  autoFocus: boolean;
  describedBy: string;
  onPreview: (stars: number) => void;
  onCommit: (stars: number) => void;
  onDraggingChange: (dragging: boolean) => void;
}) {
  const rowRef = React.useRef<HTMLDivElement>(null);
  const buttons = React.useRef<Array<HTMLButtonElement | null>>([]);
  const dragging = React.useRef(false);
  /** The stars shown before the finger went down, put back when the drag saves nothing. */
  const before = React.useRef(value);
  const lastPointerSave = React.useRef(0);
  const focusOnMount = React.useRef(autoFocus ? Math.max(1, value) : 0);

  // Back from the result: focus the stars the client is changing, not the top of the page.
  React.useEffect(() => {
    if (focusOnMount.current > 0) buttons.current[focusOnMount.current - 1]?.focus();
  }, []);

  const nearRow = (clientY: number) => {
    const rect = rowRef.current?.getBoundingClientRect();

    return !rect || (clientY >= rect.top - LIFT_SLACK_PX && clientY <= rect.bottom + LIFT_SLACK_PX);
  };

  const starUnder = (clientX: number) => {
    const rect = rowRef.current?.getBoundingClientRect();

    return rect ? starAt(clientX, rect.left, rect.width) : 1;
  };

  const endDrag = () => {
    dragging.current = false;
    onDraggingChange(false);
  };

  // The browser took the touch (a vertical scroll, a system gesture): nothing is saved, and the
  // stars go back to what they showed, so a preview never looks like a sent rating.
  const cancelDrag = () => {
    if (!dragging.current) return;

    endDrag();
    onPreview(before.current);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !event.isPrimary || event.button !== 0) return;

    // Every move until the finger lifts comes here, even off the stars.
    event.currentTarget.setPointerCapture(event.pointerId);
    before.current = value;
    dragging.current = true;
    onDraggingChange(true);
    onPreview(starUnder(event.clientX));
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current) onPreview(starUnder(event.clientX));
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;

    // Swallow the click this release may still fire, whichever way it goes.
    lastPointerSave.current = performance.now();

    // Lifted well above or below the stars: the client moved away, so nothing is saved.
    if (!nearRow(event.clientY)) {
      cancelDrag();
      return;
    }

    endDrag();
    onCommit(starUnder(event.clientX));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const next = starForKey(event.key, value);

    if (next === null || disabled) return;

    event.preventDefault();
    onPreview(next);
    buttons.current[next - 1]?.focus();
  };

  return (
    <div
      ref={rowRef}
      role="radiogroup"
      aria-label="Tu valoración, de 1 a 5 estrellas"
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelDrag}
      onKeyDown={onKeyDown}
      className="mx-auto mt-8 grid w-full max-w-[290px] touch-pan-y select-none grid-cols-5 gap-1 [-webkit-touch-callout:none]"
    >
      {Array.from({ length: STAR_COUNT }, (_, index) => {
        const star = index + 1;
        const lit = star <= value;

        return (
          <button
            key={star}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={starLabel(star)}
            tabIndex={star === Math.max(1, value) ? 0 : -1}
            // aria-disabled, not disabled: the focused star keeps focus while saving, so a
            // keyboard is still on the stars if the save fails.
            aria-disabled={disabled || undefined}
            // A finger or mouse saves when it lifts (above). Enter, Space and screen readers
            // press the button without one, and save here.
            onClick={() => {
              if (disabled) return;
              if (performance.now() - lastPointerSave.current > SAME_TAP_MS) onCommit(star);
            }}
            className="group flex aspect-square w-full items-center justify-center rounded-2xl outline-none transition focus-visible:ring-2 focus-visible:ring-[#c5a26e] aria-disabled:cursor-default"
          >
            <Star
              aria-hidden
              strokeWidth={1.5}
              className={cn(
                "h-[80%] w-[80%] transition duration-150 ease-out motion-reduce:transition-none",
                lit
                  ? "fill-[#c8963e] text-[#c8963e] drop-shadow-[0_6px_10px_rgba(200,150,62,0.35)]"
                  : "fill-transparent text-[#d3c2b1] group-hover:text-[#c8a77a]",
                lit && value === star && "scale-110",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}

function ResultStep({
  outcome,
  announce,
  onGoogle,
  onSaveComment,
  onChange,
}: {
  outcome: RatingOutcome;
  /** Move focus to the heading: the screen changed under the client's stars. */
  announce: boolean;
  /** Records that the client pressed a Google button: best effort, sent as the page leaves. */
  onGoogle: () => void;
  onSaveComment: (text: string) => Promise<RatingOutcome>;
  onChange: () => void;
}) {
  const kind = resultKind(outcome);
  const [sent, setSent] = React.useState(() => Boolean(outcome.comment));
  const copy = kind === "COMMENT" && sent ? COMMENT_SENT_COPY : resultCopy(kind);
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  // Announce the new screen to screen readers, who would otherwise stay on the old stars. A
  // link opened again starts here, so its page reads from the top as usual.
  const announceOnMount = React.useRef(announce);

  React.useEffect(() => {
    if (announceOnMount.current) headingRef.current?.focus();
  }, []);

  return (
    <div className="text-center">
      <div aria-hidden className="flex justify-center gap-1">
        {Array.from({ length: STAR_COUNT }, (_, index) => (
          <Star
            key={index}
            strokeWidth={1.5}
            className={cn(
              "h-6 w-6",
              index < outcome.rating
                ? "fill-[#c8963e] text-[#c8963e]"
                : "fill-transparent text-[#d3c2b1]",
            )}
          />
        ))}
      </div>
      <p className="sr-only">Has valorado tu visita con {starLabel(outcome.rating)}.</p>

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-5 font-serif text-[1.85rem] font-semibold leading-[1.05] tracking-[-0.035em] text-[#24211f] outline-none"
      >
        {copy.title}
      </h1>
      <p className="mx-auto mt-4 max-w-[300px] text-[0.9rem] leading-6 text-[#7d746b]">
        {copy.text}
      </p>

      {kind === "COMMENT" ? (
        <CommentForm
          initial={outcome.comment ?? ""}
          sent={sent}
          onSave={async (text) => {
            const saved = await onSaveComment(text);

            setSent(Boolean(saved.comment));
          }}
          onEdit={() => setSent(false)}
        />
      ) : null}

      <div className="mt-7 grid gap-2">
        {kind === "GOOGLE" && outcome.url ? (
          <a
            href={outcome.url}
            onClick={onGoogle}
            className={cn(primaryButton, "min-h-14 gap-2 text-base")}
          >
            <Star aria-hidden className="h-5 w-5 fill-[#e6b450] text-[#e6b450]" />
            {GOOGLE_ACTION}
          </a>
        ) : null}
        {kind === "COMMENT" && outcome.googleUrl ? (
          // Google's policy: every rating keeps a way to Google, kept quiet below the comment.
          <a
            href={outcome.googleUrl}
            onClick={onGoogle}
            className="mx-auto inline-flex min-h-9 items-center px-2 text-xs text-[#a59a90] underline underline-offset-4 transition hover:text-[#7d746b]"
          >
            {GOOGLE_QUIET_ACTION}
          </a>
        ) : null}
        <button type="button" onClick={onChange} className={textButton}>
          Cambiar valoración
        </button>
      </div>
    </div>
  );
}

/** The free-text box for 1-4 stars. Once sent it shows the text back, with a way to edit it. */
function CommentForm({
  initial,
  sent,
  onSave,
  onEdit,
}: {
  initial: string;
  sent: boolean;
  onSave: (text: string) => Promise<void>;
  onEdit: () => void;
}) {
  const [text, setText] = React.useState(initial);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fieldId = React.useId();
  const hintId = React.useId();
  const empty = text.trim().length === 0;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || empty) return;

    setSaving(true);
    setError(null);
    try {
      await onSave(text);
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 404 ? LINK_ERROR : COMMENT_ERROR);
    } finally {
      setSaving(false);
    }
  };

  if (sent) {
    return (
      <div className="mt-6 text-left">
        <p className="whitespace-pre-line rounded-2xl border border-[#eee5da] bg-white/70 px-4 py-3 text-sm leading-6 text-[#5c4a42]">
          {text.trim()}
        </p>
        <button type="button" onClick={onEdit} className={cn(textButton, "mt-1 px-1")}>
          Editar comentario
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 text-left">
      <label htmlFor={fieldId} className="text-sm font-semibold text-[#3e3934]">
        Tu comentario
      </label>
      <textarea
        id={fieldId}
        value={text}
        maxLength={MAX_COMMENT_LENGTH}
        rows={5}
        aria-describedby={hintId}
        placeholder="Cuéntanos tu experiencia…"
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
        className="mt-2 block w-full resize-none rounded-2xl border border-[#e2d5c8] bg-white px-4 py-3 text-[0.95rem] leading-6 text-[#2d211e] outline-none transition placeholder:text-[#b3a398] focus:border-[#c5a26e] focus:ring-2 focus:ring-[#c5a26e]/30"
      />
      <p id={hintId} className="mt-1.5 text-xs text-[#8b8379]">
        Solo lo verá el equipo del centro.
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-[#b94135]">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={saving || empty}
        className={cn(primaryButton, "mt-4 disabled:cursor-not-allowed disabled:opacity-50")}
      >
        {saving ? "Enviando…" : "Enviar comentario"}
      </button>
    </form>
  );
}
