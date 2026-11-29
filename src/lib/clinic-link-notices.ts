/**
 * Why a clinic's public links may not work yet, for the admin pages that show them with their QR
 * codes. A link is still shown (an admin may be preparing flyers ahead of launch) but says so.
 *
 * `programs` is null when the programmes could not be loaded: then nothing is claimed about the club
 * page, rather than telling an admin a live programme is missing when it is merely unknown.
 */
export interface ClinicLinkNotices {
  signup: string | null;
  club: string | null;
}

export const clinicLinkNotices = (
  isActive: boolean,
  programs: ReadonlyArray<{ status: string }> | null,
): ClinicLinkNotices => {
  const signup = isActive ? null : "El centro aún no está activo: el enlace no funcionará hasta activarlo.";
  const noLiveProgramme = programs !== null && !programs.some((program) => program.status === "ACTIVO");

  return {
    signup,
    // The club page answers 404 without a live programme, so the inactive notice is not enough on its own.
    club: signup ?? (noLiveProgramme ? "Sin programa activo: la página del club no se mostrará hasta publicar uno." : null),
  };
};
