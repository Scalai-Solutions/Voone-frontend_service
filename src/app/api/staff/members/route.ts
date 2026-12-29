import { PERMISSIONS } from "@/lib/auth-shared";
import { forwardResponse, staffFetch } from "@/lib/staff-api";
import { requireOwnerOrManagerSession, requirePermission } from "@/lib/staff-guard";
import { testMemberBody, testMemberSchema } from "@/lib/test-member-body";

/**
 * Staff member entry: this route only creates TEST members.
 *
 * The clinic comes from the session, never the body — so a signed-in member of one clinic
 * cannot enrol someone into another by editing a payload. `isTest: true` is set here
 * (`testMemberBody`) and never read from the body, and the schema strips every key it does not
 * name. consentMarketing and consentSource are set by the backend rather than accepted: staff
 * cannot consent to marketing on a client's behalf, and a caller must not be able to describe
 * its own provenance.
 */

const frontendOrigin = (request: Request): string => {
  const configured = process.env.NEXT_PUBLIC_APP_URL;

  if (configured) return configured.replace(/\/$/, "");

  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(/:$/, "");

  return `${protocol}://${host}`.replace(/\/$/, "");
};

const withFrontendPassLink = (payload: unknown, request: Request): unknown => {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("wallet" in payload) ||
    typeof payload.wallet !== "object" ||
    payload.wallet === null ||
    !("code" in payload.wallet) ||
    typeof payload.wallet.code !== "string" ||
    !payload.wallet.code
  ) {
    return payload;
  }

  return {
    ...payload,
    wallet: {
      ...payload.wallet,
      addToWalletUrl: `${frontendOrigin(request)}/wallet/add/${encodeURIComponent(payload.wallet.code)}`,
    },
  };
};

export async function GET(request: Request) {
  const guard = await requirePermission(PERMISSIONS.membersManage);

  if ("response" in guard) {
    return guard.response;
  }

  const url = new URL(request.url);
  const response = await staffFetch(
    `/v1/clinics/${encodeURIComponent(guard.session.clinicSlug)}/members${url.search}`,
    { method: "GET" }
  );

  return forwardResponse(response);
}

export async function POST(request: Request) {
  // Owner or manager only: adding a test member is not a reception task.
  const guard = await requireOwnerOrManagerSession(request);

  if ("response" in guard) {
    return guard.response;
  }

  const parsed = testMemberSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return Response.json(
      { code: "BAD_REQUEST", message: "Invalid request body" },
      { status: 400 }
    );
  }

  const response = await staffFetch(
    `/v1/clinics/${encodeURIComponent(guard.session.clinicSlug)}/members/pass`,
    {
      method: "POST",
      body: JSON.stringify(testMemberBody(parsed.data)),
    }
  );

  if (!response.ok) {
    return forwardResponse(response);
  }

  const payload = await response.json();

  // The backend answers 201 for a new member and 200 when an existing test member matched and
  // was updated; the form words the two differently, so the status travels in the body.
  const withLink = withFrontendPassLink(payload, request);

  return Response.json(
    typeof withLink === "object" && withLink !== null
      ? { ...withLink, created: response.status === 201 }
      : withLink,
  );
}
