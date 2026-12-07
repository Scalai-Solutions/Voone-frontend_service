import "server-only";

import { ApiError, normalizeTemplate, type Template, type TemplateApiResponse } from "@/lib/api-client";
import { sessionTemplateReads } from "@/lib/session-template-reads";
import { staffFetch } from "@/lib/staff-api";

/**
 * The session clinic's template, read on the server through the staff surface, for the dashboard
 * pages (see session-template-reads.ts: a test-mode twin is hidden from the keyless direct reads).
 * Pass the clinic id of the page's own session; `staffFetch` scopes the call to that session.
 */
const reads = sessionTemplateReads<TemplateApiResponse, Template>({
  staffFetch,
  normalize: normalizeTemplate,
  apiError: (message, status, code, detail) => new ApiError(message, status, code, detail),
});

export const getSessionClinicTemplate = reads.current;
export const getSessionClinicTemplateById = reads.byId;
