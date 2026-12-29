/**
 * Manual points for one member, as the staff route runs them. Kept out of the route file (a route
 * module may export only HTTP methods) and given its two backend-facing dependencies, so the
 * lookups it makes are unit-tested with fakes; the route passes `staffFetch` and
 * `forwardResponse`.
 */

type StaffFetch = (path: string, init?: RequestInit) => Promise<Response>;

export type CreditMemberPointsInput = {
  memberId: string;
  clinicSlug: string;
  input: {
    points?: unknown;
    label?: unknown;
    referralCode?: unknown;
    idempotencyKey?: unknown;
  } | null;
  staffFetch: StaffFetch;
  forwardResponse: (response: Response) => Promise<Response>;
};

export const creditMemberPoints = async ({
  memberId,
  clinicSlug,
  input,
  staffFetch,
  forwardResponse,
}: CreditMemberPointsInput): Promise<Response> => {
  // Rejected rather than minted here. This used to fall back to randomUUID(), which
  // looks defensive and is the opposite: the key is the only signal the backend's
  // double-credit guard has, and a server-minted one differs on every retry — so a
  // double tap at reception, or a retry after a timeout, credited twice.
  if (typeof input?.idempotencyKey !== "string" || input.idempotencyKey.length < 8) {
    return Response.json(
      { code: "BAD_REQUEST", message: "idempotencyKey is required" },
      { status: 400 },
    );
  }

  const response = await staffFetch(`/v1/members/${encodeURIComponent(memberId)}/points/credit`, {
    method: "POST",
    body: JSON.stringify({
      points: input?.points,
      reason: typeof input?.label === "string" ? input.label : undefined,
      sourceRef:
        typeof input?.referralCode === "string" && input.referralCode
          ? input.referralCode
          : undefined,
      idempotencyKey: input.idempotencyKey,
    }),
  });

  if (!response.ok) {
    return forwardResponse(response);
  }

  // The updated member, by id. This used to read the clinic's member list and search it, which is
  // only the first page of rows: a member beyond it (and, with test members listed first, any
  // member of a busy clinic) answered a false 404 AFTER the credit had been made. The backend's
  // single-member route answers the same shape and a real 404 for a member of another clinic.
  return forwardResponse(
    await staffFetch(
      `/v1/clinics/${encodeURIComponent(clinicSlug)}/members/${encodeURIComponent(memberId)}`,
      { method: "GET" },
    ),
  );
};
