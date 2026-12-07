/**
 * The dashboard's reads of the session clinic's own template, through the backend's staff
 * surface (the staff key and the session's clinic headers, added by `staffFetch`).
 *
 * The direct reads in api-client (`getCurrentClinicTemplate`, since deleted, and `getTemplate`, now
 * admin-only) carry no staff key, and the backend hides a test-mode twin from keyless requests (404), so in "Modo prueba" they
 * quietly returned null: the Mi centro editor offered to create a second card, or failed. Through
 * the staff surface a twin reads like a real clinic does, and for a real clinic the answer is the
 * same as before. Same results as the direct reads: `current` is null when there is no template
 * (a 404 included), `byId` throws on every failure. The clinic id is the caller's SESSION clinic.
 *
 * Dependencies are passed in so the rules run under node:test (api-client cannot load there):
 * the wiring in clinic-template-server.ts passes `staffFetch`, `normalizeTemplate` and `ApiError`.
 */
type StaffFetch = (path: string, init: { method: string; headers: Record<string, string> }) => Promise<Response>;

export const sessionTemplateReads = <Raw, T>(deps: {
  staffFetch: StaffFetch;
  normalize: (template: Raw) => T;
  apiError: (message: string, status: number, code?: string, detail?: string) => Error;
}) => {
  const read = async (path: string, clinicId: string, notFoundAsNull: boolean): Promise<T | null> => {
    const response = await deps.staffFetch(path, { method: "GET", headers: { "x-clinic-id": clinicId } });

    if (response.status === 404 && notFoundAsNull) return null;

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;

      throw deps.apiError(`Voone staff request failed: ${response.status}`, response.status, body?.code, body?.message);
    }

    const template = (await response.json()) as Raw | null;

    return template ? deps.normalize(template) : null;
  };

  return {
    current: (clinicId: string): Promise<T | null> =>
      read(`/v1/templates/current?clinicId=${encodeURIComponent(clinicId)}`, clinicId, true),

    byId: async (templateId: string, clinicId: string): Promise<T> => {
      const template = await read(`/v1/templates/${encodeURIComponent(templateId)}`, clinicId, false);

      if (!template) throw deps.apiError("Voone staff request failed: 404", 404, "TEMPLATE_NOT_FOUND");

      return template;
    },
  };
};
