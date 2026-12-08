/**
 * The clinic of the two non-backend logins: the mock session (AUTH_ENABLED not "true") and the
 * env-configured shared clinic login (VOONE_DEV_AUTH_*). Pure, so it is tested without Next.
 *
 * Every staff call sends `x-voone-clinic-id: <session clinicId>`, and the backend refuses it
 * (403 CLINIC_SCOPE_MISMATCH) unless that is the id of the clinic the slug in the path resolves
 * to. A guessed id therefore breaks every call, so nothing here guesses one.
 */

/**
 * The backend seed's AURÉA clinic (`prisma/seed.ts` in Voone-backend_service pins this id for
 * the slug `aurea`), so the mock session works against a freshly seeded backend.
 */
export const DEV_SEED_CLINIC = {
  clinicId: "00000000-0000-4000-8000-0000000a0001",
  clinicSlug: "aurea",
} as const;

/**
 * The env-configured clinic login's clinic. A local dev login needs, besides
 * VOONE_DEV_AUTH_EMAIL and VOONE_DEV_AUTH_PASSWORD (and optionally _PHONE and _ROLE), BOTH
 * VOONE_DEV_AUTH_CLINIC_ID and VOONE_DEV_AUTH_CLINIC_SLUG, the id being the real id behind the
 * slug (for the seed: DEV_SEED_CLINIC). With either missing the login carries no clinic, and
 * requireStaffSession refuses it visibly (409 NO_CLINIC) instead of every call answering 403.
 */
export const envLoginClinic = (
  env: Record<string, string | undefined>,
): { clinicId: string; clinicSlug: string } => {
  const clinicId = env.VOONE_DEV_AUTH_CLINIC_ID?.trim() ?? "";
  const clinicSlug = env.VOONE_DEV_AUTH_CLINIC_SLUG?.trim() ?? "";

  return clinicId && clinicSlug ? { clinicId, clinicSlug } : { clinicId: "", clinicSlug: "" };
};
