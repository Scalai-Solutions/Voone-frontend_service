"use client";

import * as React from "react";
import { Star } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import {
  GOOGLE_ACTION,
  REDIRECT_MS,
  STAR_COUNT,
  accentColor,
  outcomeCopy,
  progressPercent,
  starAt,
  starForKey,
  starLabel,
} from "@/features/review-feedback/rating-flow";
import {
  ApiError,
  recordRatingClick,
  submitRating,
  type RatingOutcome,
  type RatingPageData,
} from "@/lib/api-client";
import { cn } from "@/lib/utils";

type Phase =
  | { kind: "rate"; error: string | null }
  | { kind: "saving"; rating: number }
  /**
   * `redirect`: run the bar and move on. Off for a link opened again after rating.
   * `fresh`: reached by rating on this page (not by opening a rated link), so it is announced.
   */
  | { kind: "result"; outcome: RatingOutcome; redirect: boolean; fresh: boolean };

type ClickTarget = "google" | "form";

const SAVE_ERROR = "No hemos podido guardar tu valoración. Inténtalo de nuevo.";
const LINK_ERROR = "Este enlace no es válido.";

/** A tap that saves also fires a click; one within this window is the same tap. */
const SAME_TAP_MS = 800;

/** How far above or below the stars a finger may lift and still save the star under it. */
const LIFT_SLACK_PX = 48;

const primaryButton =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#2d211e] px-6 text-[0.95rem] font-semibold text-white shadow-[0_14px_30px_-18px_rgba(45,33,30,0.9)] transition hover:bg-[#44332e] focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#c5a26e]";

const textButton =
  "inline-flex min-h-10 items-center justify-center rounded-full px-3 text-sm font-semibold text-[#8a766b] underline-offset-4 transition hover:text-[#2d211e] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c5a26e]";

/**
 * The rating page's card: the stars, then where they lead. Lifting the finger saves the stars
 * (so a client who closes the page right after is still counted), a bar runs from 0 to 100 %
 * and the page moves on to Google (4-5) or the clinic's form (1-3). Opening the page alone saves
 * nothing.
 */
export function RatingFlow({
  token,
  clinic,
  initialOutcome,
}: {
  token: string;
  clinic: RatingPageData["clinic"];
  initialOutcome: RatingOutcome | null;
}) {
  const reduce = useReducedMotion() ?? false;
  const [phase, setPhase] = React.useState<Phase>(() =>
    initialOutcome
      ? { kind: "result", outcome: initialOutcome, redirect: false, fresh: false }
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

      setPhase({ kind: "result", outcome, redirect: outcome.url !== null, fresh: true });
    } catch (error) {
      setPhase({
        kind: "rate",
        error: error instanceof ApiError && error.status === 404 ? LINK_ERROR : SAVE_ERROR,
      });
    } finally {
      saving.current = false;
    }
  };

  const record = (target: ClickTarget) => recordRatingClick(token, target);
  const stopRedirect = () =>
    setPhase((current) => (current.kind === "result" ? { ...current, redirect: false } : current));

  // Back from Google or the form, the browser may restore this page as it was left. Its bar has
  // already run, so show the buttons instead of a finished countdown.
  React.useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;

      setPhase((current) =>
        current.kind === "result" ? { ...current, redirect: false } : current,
      );
    };

    window.addEventListener("pageshow", restored);

    return () => window.removeEventListener("pageshow", restored);
  }, []);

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
              redirect={phase.redirect}
              announce={phase.fresh}
              reduce={reduce}
              accent={accentColor(clinic.color)}
              onRecord={record}
              onStopRedirect={stopRedirect}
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
  redirect,
  announce,
  reduce,
  accent,
  onRecord,
  onStopRedirect,
  onChange,
}: {
  outcome: RatingOutcome;
  redirect: boolean;
  /** Move focus to the heading: the screen changed under the client's stars. */
  announce: boolean;
  reduce: boolean;
  accent: string;
  /** Records where the client went: best effort, sent as the page leaves. */
  onRecord: (target: ClickTarget) => void;
  onStopRedirect: () => void;
  onChange: () => void;
}) {
  const copy = outcomeCopy(outcome.destination);
  const target: ClickTarget = outcome.destination === "GOOGLE" ? "google" : "form";
  // Google's policy: every rating keeps a way to leave a Google review, not only the high ones.
  const googleLink = outcome.destination !== "GOOGLE" ? outcome.googleUrl : null;
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const url = outcome.url;

  // Announce the new screen to screen readers, who would otherwise stay on the old stars. A
  // link opened again starts here, so its page reads from the top as usual.
  const announceOnMount = React.useRef(announce);

  React.useEffect(() => {
    if (announceOnMount.current) headingRef.current?.focus();
  }, []);

  /** A button got there before the bar: the bar must not navigate a second time. */
  const follow = (to: ClickTarget) => {
    onRecord(to);
    onStopRedirect();
  };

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

      {redirect && url && copy.redirecting ? (
        <RedirectBar
          label={copy.redirecting}
          accent={accent}
          reduce={reduce}
          // The bar stays full while the browser leaves.
          onDone={() => {
            onRecord(target);
            window.location.assign(url);
          }}
        />
      ) : null}

      <div className="mt-7 grid gap-2">
        {url && copy.action ? (
          <a href={url} onClick={() => follow(target)} className={primaryButton}>
            {copy.action}
          </a>
        ) : null}
        {googleLink ? (
          <a href={googleLink} onClick={() => follow("google")} className={textButton}>
            {GOOGLE_ACTION}
          </a>
        ) : null}
        <button type="button" onClick={onChange} className={textButton}>
          Cambiar valoración
        </button>
      </div>
    </div>
  );
}

/** The 0 → 100 % bar, with where it leads written above it. Calls `onDone` once, at 100 %. */
function RedirectBar({
  label,
  accent,
  reduce,
  onDone,
}: {
  label: string;
  accent: string;
  reduce: boolean;
  onDone: () => void;
}) {
  const [percent, setPercent] = React.useState(0);
  const done = React.useRef(onDone);
  const stepped = React.useRef(reduce);

  React.useEffect(() => {
    done.current = onDone;
    stepped.current = reduce;
  });

  React.useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = now - start;

      setPercent(progressPercent(elapsed, REDIRECT_MS, stepped.current));

      if (elapsed >= REDIRECT_MS) {
        done.current();

        return;
      }

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="mt-7 text-left">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-[#3e3934]">{label}</p>
        <span aria-hidden className="text-sm font-semibold tabular-nums text-[#8b8379]">
          {percent}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(percent / 10) * 10}
        className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#efe6dc]"
      >
        <div
          className="h-full rounded-full"
          style={{ width: `${percent}%`, backgroundColor: accent }}
        />
      </div>
    </div>
  );
}
