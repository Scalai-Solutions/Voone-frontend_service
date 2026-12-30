import type { Permission, Role } from "@/lib/auth-shared";

export type WalletProvider = "google" | "apple";
export type ProviderStatus = "added" | "not_added" | "unavailable" | "failed";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The backend's machine-readable code, e.g. "MEMBERSHIP_DATA_INVALID". */
    readonly code?: string,
    /**
     * The backend's own message. Its validation errors are written as the Spanish copy a
     * form should show the member, so this is display text rather than debug detail.
     * Absent when the backend marked the error unsafe to expose.
     */
    readonly detail?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface TemplatePreset {
  id: string;
  name: string;
  hexBackgroundColor: string;
  previewImageUrl?: string | null;
}

export interface TemplateTreatmentInput {
  name: string;
  priceEuro?: number;
  pointsAllotted: number;
}

export interface TierRewardInput {
  name: string;
  rewardText?: string;
  /**
   * Lifetime points at which a member reaches this tier. What makes a tier a tier
   * rather than a label — without it nothing can decide which one a member is in.
   */
  minLifetimePoints: number;
  /** Reward steps inside this tier, and the points between them. Per tier, not per
   * clinic: one ladder cannot let Bronze be five steps of 200 while Diamond is ten of
   * 3000. */
  milestoneCount: number;
  pointsToNextMilestone: number;
}

export interface MilestoneRewardsInput {
  milestoneCount: number;
  pointsToNextMilestone: number;
  priceAmount: number;
  pointsAwarded: number;
}

export interface SaveTemplateInput {
  presetId: string;
  programName: string;
  hexBackgroundColor: string;
  logoUrl?: string;
  logoOnDarkUrl?: string;
  heroImageUrl?: string;
  websiteUrl?: string;
  appointmentUrl?: string;
  appLinkText?: string;
  appLinkDescription?: string;
  /** Buttons beside the main one; left out, the backend keeps the saved ones. */
  extraButtons?: Array<{ label: string; url: string }>;
  pointsLabel: string;
  tierLabel: string;
  benefitsText: string;
  infoText: string;
  /** Left out when only the design changed: the backend then leaves the catalogue untouched. */
  treatments?: TemplateTreatmentInput[];
}

export interface VooneTemplateButton {
  label: string;
  url: string;
  description?: string;
  primary: boolean;
}

export interface VooneTemplateTextModule {
  label: string;
  value: string;
}

export interface SaveVooneTemplateInput {
  presetId?: string;
  name: string;
  description?: string;
  programName: string;
  hexBackgroundColor: string;
  logoUrl?: string;
  heroImageUrl?: string;
  pointsLabel: string;
  tierLabel: string;
  benefitsText?: string;
  infoText?: string;
  buttons: VooneTemplateButton[];
  textModules: VooneTemplateTextModule[];
}

export interface VooneTemplate extends SaveVooneTemplateInput {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  preset?: TemplatePreset | null;
}

export interface Template {
  id: string;
  clinicId?: string;
  presetId?: string;
  programName: string;
  hexBackgroundColor: string;
  logoUrl?: string | null;
  logoOnDarkUrl?: string | null;
  heroImageUrl?: string | null;
  websiteUrl?: string | null;
  appointmentUrl?: string | null;
  appLinkText?: string | null;
  appLinkDescription?: string | null;
  /** Further card buttons, listed in Google's Detalles. */
  extraButtons?: Array<{ label: string; url: string }> | null;
  pointsLabel: string;
  tierLabel: string;
  benefitsText: string;
  infoText: string;
  /**
   * True when the clinic has a live (ACTIVO) onboarding programme. The pass then shows each
   * member's tier benefits, and benefitsText is only a fallback the editor should not offer.
   */
  hasActiveProgramme?: boolean;
  status?: "PENDING" | "ACTIVE" | "FAILED";
  preset?: TemplatePreset;
  clinic?: { id: string; name: string };
  treatments?: TemplateTreatmentInput[];
  name?: string;
  clinicBranding?: string;
  backgroundColor?: string;
  benefits?: string;
  memberCount: number;
  walletStatus: Record<WalletProvider, ProviderStatus>;
}

export type VoonePlan = "starter" | "medium" | "pro";

export interface ClinicUser {
  id: string;
  name?: string | null;
  email: string;
  role: string;
  permissions: Permission[];
  hasPassword?: boolean;
  onboardingPasswordGeneratedAt?: string | null;
  onboardingCredentialsSentAt?: string | null;
}

export interface AdminClinicTemplate {
  id: string;
  presetId?: string;
  programName: string;
  hexBackgroundColor: string;
  logoUrl?: string | null;
  heroImageUrl?: string | null;
  websiteUrl?: string | null;
  appointmentUrl?: string | null;
  appLinkText?: string | null;
  appLinkDescription?: string | null;
  pointsLabel: string;
  tierLabel: string;
  benefitsText: string;
  infoText: string;
  tierRewards: TierRewardInput[];
  milestoneRewards: MilestoneRewardsInput;
  status: "PENDING" | "ACTIVE" | "FAILED";
  walletStatus: Record<WalletProvider, ProviderStatus>;
}

export type TemplateApiResponse = Omit<Partial<Template>, "walletStatus"> & {
  id: string;
  programName: string;
  hexBackgroundColor: string;
  pointsLabel: string;
  tierLabel: string;
  benefitsText: string;
  infoText: string;
  walletClasses?: Array<{ provider: string; status: string }>;
  clinic?: { id: string; name: string; members?: unknown };
};

const emptyWalletStatus = (): Record<WalletProvider, ProviderStatus> => ({
  google: "not_added",
  apple: "not_added",
});

const providerKey = (provider: string): WalletProvider | null => {
  const normalized = provider.toLowerCase();

  return normalized === "google" || normalized === "apple" ? normalized : null;
};

const syncStatusToProviderStatus = (status: string): ProviderStatus => {
  if (status === "SYNCED") return "added";
  if (status === "FAILED") return "failed";
  return "not_added";
};

export const normalizeTemplate = (template: TemplateApiResponse): Template => {
  const walletStatus = emptyWalletStatus();

  for (const walletClass of template.walletClasses ?? []) {
    const provider = providerKey(walletClass.provider);

    if (provider) {
      walletStatus[provider] = syncStatusToProviderStatus(walletClass.status);
    }
  }

  return {
    ...template,
    name: template.name ?? template.programName,
    clinicBranding: template.clinicBranding ?? template.clinic?.name,
    backgroundColor: template.backgroundColor ?? template.hexBackgroundColor,
    benefits: template.benefits ?? template.benefitsText,
    memberCount: template.memberCount ?? 0,
    walletStatus,
  };
};

export interface Member {
  id: string;
  name: string;
  code: string | null;
  identity: string;
  /** Canonical E.164, when the member has one; the edit form prefills it. */
  phone?: string | null;
  email?: string | null;
  birthDate?: string | null;
  birthYear?: number | null;
  sex?: "mujer" | "hombre" | "otro" | "prefiero_no_decirlo" | null;
  /**
   * A test member: lives in the real clinic like any member but never counts in a figure.
   * Absent on an older backend; treat absent like false.
   */
  isTest?: boolean;
  templateId: string;
  templateName: string;
  points: number;
  moneySpent: number;
  lastVisitedAt: string | null;
  tier: string;
  walletStatus: Record<WalletProvider, ProviderStatus>;
  /**
   * Whether the member's Apple card can update by itself. null: no Apple card, or Apple is
   * unavailable. false: the card is added but no phone is registered for updates. Absent on
   * older backends; treat absent like null.
   */
  appleUpdatesRegistered?: boolean | null;
  history: Array<{
    id: string;
    label: string;
    points: number;
    date: string;
    /** The visit this row records, when it is one reception may void. */
    visitId?: string;
    /** True on the row that took a voided visit's progress back. */
    voided?: boolean;
  }>;
  /** On the member's own page, at a clinic with a live programme: their recommendations. */
  referral?: {
    referred: number;
    counted: number;
    steps: Array<{ n: number; title: string; reached: boolean }>;
    next: { n: number; title: string; remaining: number } | null;
  };
}

export interface MemberPassWallet {
  addToWalletUrl: string | null;
  code: string | null;
  passes: Record<WalletProvider, { available: boolean; url: string | null }>;
  /** Test mode while Google Wallet is in demo mode: only the Apple pass was issued. */
  googlePreview?: boolean;
}

export interface StaffMemberPassResult {
  member: Member;
  wallet: MemberPassWallet;
  /** True when the member was created (201), false when an existing test member matched and was updated (200); set by the proxy. */
  created?: boolean;
  /** What happened to the referral code sent with a test member (absent when none was sent). */
  referral?: { recorded: boolean; reason?: string };
}

export interface SendMemberPassEmailResult {
  /** "skipped": test mode never sends an email; the link and passes come back to show instead. */
  status: "sent" | "skipped";
  email: string | null;
  addToWalletUrl?: string;
  googlePreview?: boolean;
}

export interface Treatment {
  id: string;
  name: string;
  priceEuro?: number | null;
  points: number;
}

export interface Clinic {
  id: string;
  slug: string;
  name: string;
  addressLine: string;
  pincode: string;
  isActive: boolean;
  privacyPolicyVersion: string;
  voonePlan: VoonePlan;
  /**
   * Billing details for invoicing the centre. Null when never filled in; absent on an older
   * backend, so a screen must treat a missing field like null rather than crash on it.
   */
  billingName?: string | null;
  billingTaxId?: string | null;
  billingEmail?: string | null;
  billingAddressLine?: string | null;
  billingPostalCode?: string | null;
  /** How members reach the centre: call and email buttons on the wallet card. Null when unset. */
  contactPhone?: string | null;
  contactEmail?: string | null;
  notificationsMonthlyQuota: number;
  notificationsUsedThisMonth: number;
  notificationsRemainingThisMonth: number;
  members: number;
  templates: number;
  status: "active" | "setup";
  /**
   * The clinic's latest collected payment (amountCents includes IVA), on the admin's clinic list
   * and detail. Null when it has paid nothing; absent on write responses, so treat missing like null.
   */
  lastPayment?: { paidAt: string; amountCents: number; currency: string } | null;
  users: ClinicUser[];
  onboardingCredentials?: {
    email: string;
    setupUrl?: string | null;
    setupTokenExpiresAt?: string | null;
    generatedAt?: string | null;
    sentAt?: string | null;
    hasPassword: boolean;
  } | null;
  treatments?: Treatment[];
  template?: AdminClinicTemplate | null;
  /**
   * True when the card is not fully the clinic's own: the backend sets it when there is no own
   * logo, no template, or a borrowed hero image or dark-background logo.
   */
  usesDefaultLogo?: boolean;
}

export type NotificationType =
  | "BROADCAST"
  | "SEGMENT"
  | "SINGLE"
  | "POINTS"
  | "TIER"
  | "BIRTHDAY"
  | "BONO_REMINDER"
  | "REVIEW_REQUEST"
  | "REFERRAL_PROMO"
  | "REWARD_EXPIRING";
export type NotificationStatus =
  "QUEUED" | "PROCESSING" | "SENT" | "PARTIAL_FAILED" | "FAILED" | "CANCELLED";
export type NotificationDeliveryStatus =
  "QUEUED" | "SENT" | "DOWNGRADED" | "FAILED" | "SKIPPED";
export type NotifyOnCredit = "NEVER" | "MILESTONE_AND_TIER" | "ALWAYS";

export interface NotificationMessageInput {
  header: string;
  body: string;
  actionUrl?: string;
  notify: boolean;
  scheduledAt?: string;
}

export interface NotificationSegmentInput {
  tier?: string;
  inactiveDays?: number;
  lastVisitBefore?: string;
  categoryNotVisited?: string;
  /** The auto-created segment: members holding a bono with sessions left. */
  activeBono?: boolean;
  sex?: NonNullable<Member["sex"]>;
  /** Inclusive, in whole years. Members with no birth data never match. */
  ageMin?: number;
  ageMax?: number;
  /** 1-12. */
  birthMonth?: number;
  /** "YYYY-MM-DD": signed up on or after this day. */
  joinedAfter?: string;
  /** Only the clinic's test members; never counts toward the quota or any figure. */
  testOnly?: boolean;
}

export interface SegmentNotificationInput extends NotificationMessageInput {
  segment: NotificationSegmentInput;
}

/**
 * A saved audience (the Audiencias tab): a name plus the segment criteria it filters members
 * by. The criteria are the same shape a segment send accepts, so what a centre saves is exactly
 * what a message can target.
 */
export interface ClinicAudience {
  id: string;
  name: string;
  criteria: NotificationSegmentInput;
  /** How many members the criteria match today; resolved by the backend on every read. */
  memberCount: number;
  updatedAt: string;
}

/** The centre's saved audiences (Audiencias), newest first. */
export function getAudiences(clinicId: string, apiBase?: string) {
  return staffProxyFetch<ClinicAudience[]>(
    `/clinics/${encodeURIComponent(clinicId)}/audiences`,
    { method: "GET" },
    apiBase,
  );
}

/** Saves a named audience. Server-side validation: a name, and criteria a send can target. */
export function createAudience(
  clinicId: string,
  input: { name: string; criteria: NotificationSegmentInput },
  apiBase?: string,
) {
  return staffProxyFetch<ClinicAudience>(
    `/clinics/${encodeURIComponent(clinicId)}/audiences`,
    { method: "POST", body: JSON.stringify(input) },
    apiBase,
  );
}

/** Removes a saved audience. Scoped to the clinic by the backend. */
export function deleteAudience(
  clinicId: string,
  audienceId: string,
  apiBase?: string,
) {
  return staffProxyFetch<{ status: "deleted" }>(
    `/clinics/${encodeURIComponent(clinicId)}/audiences/${encodeURIComponent(audienceId)}`,
    { method: "DELETE" },
    apiBase,
  );
}

export interface NotificationSummary {
  id: string;
  clinicId: string;
  type: NotificationType;
  header: string;
  body: string;
  actionUrl?: string | null;
  notify: boolean;
  segmentJson?: unknown;
  status: NotificationStatus;
  scheduledAt?: string | null;
  createdBy?: string | null;
  createdAt: string;
  providerMessageId?: string | null;
}

export interface NotificationCounts {
  total: number;
  sent: number;
  downgraded: number;
  failed: number;
  skipped: number;
}

export interface NotificationCreatedResponse {
  notificationId: string;
  status: NotificationStatus;
}

export interface NotificationListResponse {
  items: NotificationSummary[];
  nextCursor: string | null;
}

export interface NotificationStatusResponse {
  notification: NotificationSummary;
  counts: NotificationCounts;
}

export interface NotificationQuotaResponse {
  used: number;
  remaining: number;
  resetsAt: string | null;
}

/** The automated messages. Mirrors the backend catalog (modules/notifications/automations). */
export type AutomationEvent =
  | "BIRTHDAY"
  | "BONO_INACTIVE"
  | "REVIEW_REQUEST"
  | "REFERRAL_PROMO"
  | "TIER_UPGRADE"
  | "REWARD_EXPIRING";

/** A clinic's own value an automation needs before it can be switched on. */
export type ClinicVariableKey = "googleReviewUrl";

/** A timing threshold a clinic can tune per automation (mirrors the backend catalog). */
export type TimingKey = "inactiveDays" | "minVisits" | "activeDays" | "daysBefore";

export interface TimingField {
  key: TimingKey;
  label: string;
  /** Shown after the number ("días", "visitas"). */
  unit: string;
  min: number;
  max: number;
  default: number;
}

export type AutomationTiming = Partial<Record<TimingKey, number>>;

export interface AutomationSetting {
  enabled: boolean;
  header: string;
  body: string;
  /** true = a real push, false = a silent card message. */
  notify: boolean;
  /** Resolved thresholds: every key the event's catalog `timing` declares. Absent from catalog
   *  defaults and from backends that predate per-clinic timing. */
  timing?: AutomationTiming;
}

/**
 * The review request's opt-in rating page (/opina): the member gets their own link every N
 * visits, and their stars send them on to Google (4-5) or the clinic's form (1-3).
 */
export interface RatingPageDefinition {
  /** The copy that sends the member's link, offered when the clinic switches the page on. */
  body: string;
  /** The {variables} the copy may also use while the page is on. */
  variables: string[];
  /** "Send every N visits": the label, unit, range and default. */
  everyVisits: Omit<TimingField, "key">;
}

export interface AutomationCatalogEntry {
  event: AutomationEvent;
  label: string;
  description: string;
  /** The {variables} the copy may use. */
  variables: string[];
  marketing: boolean;
  requires?: ClinicVariableKey;
  /** Thresholds the clinic may change; absent for events that have none. */
  timing?: TimingField[];
  defaults: AutomationSetting;
  /** REVIEW_REQUEST only, and only from backends that have the rating page. */
  ratingPage?: RatingPageDefinition;
}

export interface NotificationSettings {
  notifyOnCredit: NotifyOnCredit;
  marketingEnabled: boolean;
  googleReviewUrl: string | null;
  /**
   * The review request links to the rating page instead of straight to Google. Off until the
   * clinic switches it on. These three are absent from backends that predate the page.
   */
  ratingPageEnabled?: boolean;
  /** With the page on: ask after every this-many visits, until the member rates. */
  ratingEveryVisits?: number;
  /** The clinic's own form that 1-3 stars are sent on to. */
  googleFormUrl?: string | null;
  automations: Record<AutomationEvent, AutomationSetting>;
}

/** Only what changed: a screen that does not know a field can never overwrite it. */
export type NotificationSettingsPatch = Partial<
  Omit<NotificationSettings, "automations">
> & {
  automations?: Partial<Record<AutomationEvent, Partial<AutomationSetting>>>;
};

export interface ClinicGeoLocation {
  id?: string;
  name: string;
  latitude: number;
  longitude: number;
}

export interface ClinicGeoLocationsResponse {
  locations: ClinicGeoLocation[];
  note: string;
}

export interface WalletInfrastructure {
  appleCertificateExpiresAt: string;
  appleEnabled: boolean;
  googlePublishingStatus: "demo" | "live";
  recentErrors: Array<{
    provider: WalletProvider;
    count: number;
    label: string;
  }>;
}

export interface PlatformOverview {
  totalClinics: number;
  totalMembers: number;
  wallet: WalletInfrastructure;
}

export interface TopClientThisMonth {
  memberId: string;
  name: string;
  /** What the client paid this month, in cents (PaidVisit.paidCents, medicine included). */
  amountCents: number;
}

/**
 * GET /v1/dashboard/overview.
 *
 * Every field added by the month-scoped release is optional: an older backend does not send
 * them, and a page must show "—" for a missing figure rather than NaN or a made-up 0. Money
 * fields are cents. revenueThisMonthCents, moneySpentTotalCents and the top clients are what was
 * paid (PaidVisit.paidCents, medicine included); revenueAllTimeCents is what earns progress.
 */
export interface DashboardOverview {
  activeMembers: number;
  /**
   * CHANGED MEANING. New backend: points credited this month, in display units. Old backend: the
   * all-time sum of paid euros. Only read it when `revenueAllTimeCents` is present (see
   * hasMonthScopedMetrics in lib/dashboard-overview.ts).
   */
  pointsIssuedThisMonth: number;
  walletAdds: number;
  recentActivity: Array<{ id: string; label: string; date: string }>;
  /** What clients paid through visits this month (Europe/Madrid calendar month), in cents, medicine included. */
  revenueThisMonthCents?: number;
  /** All-time paid visits, in cents. Its presence marks the new backend. */
  revenueAllTimeCents?: number;
  /** All-time paid visits, in cents (same figure as revenueAllTimeCents). */
  moneySpentTotalCents?: number;
  rewardsRedeemedThisMonth?: number;
  /** Top five by euros this month, biggest first. */
  topClientsThisMonth?: TopClientThisMonth[];
  /** Referrals that count so far (the referred person has paid), all time. */
  referralsCounted?: number;
  /** Every referral recorded at sign-up, counted or still waiting for a first payment. */
  referralsTotal?: number;
  /** 5-star ratings that pressed the rating page's Google review button, all time. */
  fiveStarGoogleClicks?: number;
}

const appleEnabled = process.env.NEXT_PUBLIC_APPLE_WALLET_ENABLED === "true";

const mockTemplatePresets: TemplatePreset[] = [
  { id: "classic-gold", name: "Classic Gold", hexBackgroundColor: "#ead0bd" },
  { id: "modern-dark", name: "Modern Dark", hexBackgroundColor: "#2a2e35" },
  { id: "fresh-mint", name: "Fresh Mint", hexBackgroundColor: "#d8efe3" },
];

const mockClinics: Clinic[] = [];

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = process.env.NEXT_PUBLIC_VOONE_API_URL;

  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_VOONE_API_URL is not configured");
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      code?: string;
      message?: string;
    } | null;

    throw new ApiError(
      `Voone API request failed: ${response.status}`,
      response.status,
      body?.code,
      body?.message,
    );
  }

  return response.json() as Promise<T>;
}

/**
 * Calls this app's own route handlers rather than the backend.
 *
 * Relative by design: the handler runs on our server, holds STAFF_API_KEY, and derives the
 * clinic from the session — so the browser never sees the key and cannot choose the clinic.
 * Browser-only for the same reason a relative URL is: every caller is a client component.
 *
 * No mock fallback. These are writes, and a write that reports success while persisting
 * nothing is the failure mode worth avoiding most.
 */
function proxyFetch<T>(path: string, init: RequestInit): Promise<T> {
  return proxyFetchUrl<T>(`/api${path}`, init);
}

async function proxyFetchUrl<T>(url: string, init: RequestInit): Promise<T> {
  const response = await proxyResponse(url, init);

  return response.json() as Promise<T>;
}

/** proxyFetchUrl's request and error handling, for a caller that also reads a header. */
async function proxyResponse(url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      code?: string;
      message?: string;
    } | null;

    throw new ApiError(
      `Voone staff request failed: ${response.status}`,
      response.status,
      body?.code,
      body?.message,
    );
  }

  return response;
}

/** The staff routes, where the session picks the clinic. */
export const STAFF_API_BASE = "/api/staff";

/**
 * Staff-scoped calls: `${apiBase}/<path>`, /api/staff unless a caller passes the admin's
 * per-clinic base (see features/members/staff-scope.tsx).
 */
const staffProxyFetch = <T>(
  path: string,
  init: RequestInit,
  apiBase: string = STAFF_API_BASE,
) => proxyFetchUrl<T>(`${apiBase}${path}`, init);

/** Voone-admin calls: /api/admin/<path>. A different surface with a different guard. */
const adminProxyFetch = <T>(path: string, init: RequestInit = {}) =>
  proxyFetch<T>(`/admin${path}`, init);

export type ImageUploadKind = "logo" | "logoOnDark" | "hero";

/**
 * Uploads an image through this app's own route handler, which adds the staff key and, for
 * a clinic, takes the slug from the session. The file goes as the raw request body with its
 * own Content-Type (not multipart), which is what the backend reads. Errors carry the
 * backend's Spanish message as `detail`, the same shape proxyFetch produces.
 */
export async function uploadImage(
  file: File,
  kind: ImageUploadKind,
  scope: "clinic" | "admin",
): Promise<{ url: string; warnings: string[] }> {
  const response = await fetch(
    `/api/${scope === "admin" ? "admin" : "staff"}/images?kind=${encodeURIComponent(kind)}`,
    {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    },
  );

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      code?: string;
      message?: string;
    } | null;

    throw new ApiError(
      `Voone image upload failed: ${response.status}`,
      response.status,
      body?.code,
      body?.message,
    );
  }

  const body = (await response.json().catch(() => null)) as {
    url?: string;
    warnings?: unknown;
  } | null;

  if (!body?.url) {
    throw new ApiError("Voone image upload returned no URL", response.status);
  }

  return {
    url: body.url,
    // Things the clinic could improve; the image was stored. Older backends send none.
    warnings: Array.isArray(body.warnings)
      ? body.warnings.filter((item): item is string => typeof item === "string")
      : [],
  };
}

async function withMockFallback<T>(
  request: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await request();
  } catch (error) {
    // A 404 means the backend does not implement this endpoint yet, which is precisely the
    // case these fallbacks exist for — most of the dashboard reads against routes that have
    // never been built. Anything else is a real failure and still propagates: a 500 or a
    // 403 must not be quietly replaced with fabricated data.
    //
    // Needed as soon as NEXT_PUBLIC_VOONE_API_URL was configured. Before that the missing
    // variable threw something that was not an ApiError, so every read fell back and the
    // dashboard rendered; pointing it at a real backend turned those reads into 404s and
    // took the pages down with a 500.
    if (error instanceof ApiError && error.status !== 404) {
      throw error;
    }

    return fallback;
  }
}

/**
 * The templates visible to one clinic. The backend scopes the list by x-clinic-id, so a
 * caller with no single clinic in hand (the admin overview) cannot use this and must read
 * what it needs from the admin clinic list instead.
 */
export function getTemplatePresets() {
  return withMockFallback(
    () => apiFetch<TemplatePreset[]>("/v1/templates/presets"),
    mockTemplatePresets,
  );
}

export function getVooneTemplates() {
  return apiFetch<VooneTemplate[]>("/v1/voone-templates");
}

export function getVooneTemplate(templateId: string) {
  return apiFetch<VooneTemplate>(
    `/v1/voone-templates/${encodeURIComponent(templateId)}`,
  );
}

/**
 * One template, read on behalf of the clinic it belongs to. The backend compares the
 * x-clinic-id header with the template's clinic, so the id passed here must be the
 * clinic's own: the session's for an owner, the opened clinic's for an administrator.
 *
 * ADMIN-ONLY and KEYLESS: it carries no staff key, and the backend hides a test-mode twin from
 * keyless requests (404). Its one caller is the admin card page; the dashboard reads the
 * session clinic's template through `session-template-reads.ts` (the staff surface) instead.
 */
export function getTemplate(templateId: string, clinicId: string) {
  return apiFetch<TemplateApiResponse>(`/v1/templates/${templateId}`, {
    headers: { "x-clinic-id": clinicId },
  }).then(normalizeTemplate);
}

/**
 * Creates or updates the clinic's template.
 *
 * Routed through this app's server so the write carries STAFF_API_KEY without the browser
 * holding it, and so the clinic is taken from the session rather than this argument — the
 * clinicId argument is therefore ignored, and kept only so the existing call sites in
 * template-form.tsx need no change.
 *
 * The mock fallback is gone. It used to return a fabricated Template when the request
 * failed for any reason other than an HTTP status, which meant a clinic could redesign its
 * pass, see the change confirmed, and have nothing saved.
 */
export function saveTemplate(
  input: SaveTemplateInput,
  templateId: string | undefined,
  clinicId: string,
) {
  void clinicId;

  return staffProxyFetch<Template>(
    templateId ? `/templates/${templateId}` : "/templates",
    {
      method: templateId ? "PATCH" : "POST",
      body: JSON.stringify(input),
    },
  );
}

export function saveAdminTemplate(
  input: SaveTemplateInput,
  templateId: string | undefined,
  clinicId: string,
) {
  return adminProxyFetch<Template>(
    templateId ? `/templates/${templateId}` : "/templates",
    {
      method: templateId ? "PATCH" : "POST",
      body: JSON.stringify({ ...input, clinicId }),
    },
  );
}

export function saveAdminVooneTemplate(
  input: SaveVooneTemplateInput,
  templateId?: string,
) {
  return adminProxyFetch<VooneTemplate>(
    templateId
      ? `/voone-templates/${encodeURIComponent(templateId)}`
      : "/voone-templates",
    {
      method: templateId ? "PATCH" : "POST",
      body: JSON.stringify(input),
    },
  );
}

export function broadcastNotification(
  clinicId: string,
  input: NotificationMessageInput,
  idempotencyKey?: string,
  apiBase?: string,
) {
  return staffProxyFetch<NotificationCreatedResponse>(
    `/clinics/${encodeURIComponent(clinicId)}/notifications/broadcast`,
    {
      method: "POST",
      body: JSON.stringify(input),
      headers: idempotencyKey
        ? { "Idempotency-Key": idempotencyKey }
        : undefined,
    },
    apiBase,
  );
}

export function sendSegmentNotification(
  clinicId: string,
  input: SegmentNotificationInput,
  idempotencyKey?: string,
  apiBase?: string,
) {
  return staffProxyFetch<NotificationCreatedResponse>(
    `/clinics/${encodeURIComponent(clinicId)}/notifications/segment`,
    {
      method: "POST",
      body: JSON.stringify(input),
      headers: idempotencyKey
        ? { "Idempotency-Key": idempotencyKey }
        : undefined,
    },
    apiBase,
  );
}

export function sendMemberNotification(
  memberId: string,
  input: Omit<NotificationMessageInput, "scheduledAt">,
  idempotencyKey?: string,
) {
  return staffProxyFetch<NotificationCreatedResponse>(
    `/members/${encodeURIComponent(memberId)}/notifications`,
    {
      method: "POST",
      body: JSON.stringify(input),
      headers: idempotencyKey
        ? { "Idempotency-Key": idempotencyKey }
        : undefined,
    },
  );
}

export function getNotifications(
  clinicId: string,
  filters: {
    status?: NotificationStatus;
    type?: NotificationType;
    cursor?: string;
  } = {},
) {
  const params = new URLSearchParams();

  if (filters.status) params.set("status", filters.status);
  if (filters.type) params.set("type", filters.type);
  if (filters.cursor) params.set("cursor", filters.cursor);

  const query = params.toString();

  return staffProxyFetch<NotificationListResponse>(
    `/clinics/${encodeURIComponent(clinicId)}/notifications${query ? `?${query}` : ""}`,
    { method: "GET" },
  );
}

export function getNotification(notificationId: string, apiBase?: string) {
  return staffProxyFetch<NotificationStatusResponse>(
    `/notifications/${encodeURIComponent(notificationId)}`,
    { method: "GET" },
    apiBase,
  );
}

export function deleteNotification(notificationId: string) {
  return staffProxyFetch<void>(
    `/notifications/${encodeURIComponent(notificationId)}`,
    {
      method: "DELETE",
    },
  );
}

export function getMemberNotificationQuota(memberId: string) {
  return staffProxyFetch<NotificationQuotaResponse>(
    `/members/${encodeURIComponent(memberId)}/notification-quota`,
    { method: "GET" },
  );
}

export function getNotificationSettings(clinicId: string) {
  return staffProxyFetch<NotificationSettings>(
    `/clinics/${encodeURIComponent(clinicId)}/notification-settings`,
    { method: "GET" },
  );
}

export function patchNotificationSettings(
  clinicId: string,
  patch: NotificationSettingsPatch,
) {
  return staffProxyFetch<NotificationSettings>(
    `/clinics/${encodeURIComponent(clinicId)}/notification-settings`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
}

/** One rating from the review request's rating page, as the clinic's Opiniones page lists it. */
export interface ReviewFeedbackItem {
  id: string;
  memberId: string;
  memberName: string;
  /** When the visit that triggered the request happened; null if that visit was deleted. */
  visitDate: string | null;
  /** 1 to 5. */
  rating: number;
  ratedAt: string;
  /** The page sent the client on to the clinic's Google reviews. */
  googleClicked: boolean;
  /** The page sent the client on to the clinic's own form (ratings from before comments). */
  formClicked: boolean;
  /** What the client wrote under 1-4 stars; null or absent (older backend) when nothing. */
  comment?: string | null;
}

export interface ReviewFeedbackListResponse {
  items: ReviewFeedbackItem[];
  nextCursor: string | null;
}

/** The clinic's ratings, newest first, a page at a time. */
export function getReviewFeedback(clinicId: string, cursor?: string | null) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";

  return staffProxyFetch<ReviewFeedbackListResponse>(
    `/clinics/${encodeURIComponent(clinicId)}/review-feedback${query}`,
    { method: "GET" },
  );
}

export function getAutomationCatalog() {
  return staffProxyFetch<{ automations: AutomationCatalogEntry[] }>(
    "/notification-automations/catalog",
    { method: "GET" },
  ).then((response) => response.automations);
}

export function getClinicGeoLocations(clinicId: string) {
  return staffProxyFetch<ClinicGeoLocationsResponse>(
    `/clinics/${encodeURIComponent(clinicId)}/geo-locations`,
    { method: "GET" },
  );
}

export function saveClinicGeoLocations(
  clinicId: string,
  locations: ClinicGeoLocation[],
) {
  return staffProxyFetch<ClinicGeoLocationsResponse>(
    `/clinics/${encodeURIComponent(clinicId)}/geo-locations`,
    { method: "PUT", body: JSON.stringify({ locations }) },
  );
}

/** Which members a list answers: everyone (the backend's default), real ones only, or test ones only. */
export type MemberKind = "all" | "real" | "test";

export type MemberListParams = {
  q?: string;
  tier?: string;
  kind?: MemberKind;
  limit?: number;
  offset?: number;
};

const memberListPath = (params: MemberListParams) => {
  const query = new URLSearchParams();

  if (params.q) query.set("q", params.q);
  if (params.tier) query.set("tier", params.tier);
  if (params.kind) query.set("kind", params.kind);
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  if (params.offset !== undefined) query.set("offset", String(params.offset));

  return `/members${query.toString() ? `?${query}` : ""}`;
};

export function getMembers(params: MemberListParams = {}, apiBase?: string) {
  return staffProxyFetch<Member[]>(memberListPath(params), { method: "GET" }, apiBase);
}

export type MemberPage = {
  members: Member[];
  /** Members matching the search, tier and kind across every page; null if the backend did not say. */
  total: number | null;
  /** The clinic's real members, clinic-wide (X-Real-Count; ignores q, tier and kind); null if unsent. */
  realCount: number | null;
  /** The clinic's test members, clinic-wide (X-Test-Count; ignores q, tier and kind); null if unsent. */
  testCount: number | null;
};

const countHeader = (response: Response, name: string): number | null => {
  const header = response.headers.get(name);
  const count = header === null ? Number.NaN : Number(header);

  return Number.isInteger(count) && count >= 0 ? count : null;
};

/**
 * One page of members with the total matching the filters (the X-Total-Count header) and the
 * clinic's real and test member counts (X-Real-Count, X-Test-Count), which are clinic-wide and
 * do not follow the search, tier or kind.
 */
export async function getMembersPage(
  params: MemberListParams,
  apiBase: string = STAFF_API_BASE,
): Promise<MemberPage> {
  const response = await proxyResponse(`${apiBase}${memberListPath(params)}`, { method: "GET" });

  return {
    members: (await response.json()) as Member[],
    total: countHeader(response, "X-Total-Count"),
    realCount: countHeader(response, "X-Real-Count"),
    testCount: countHeader(response, "X-Test-Count"),
  };
}

export type MemberTierCount = { tier: string; count: number };

/**
 * Every tier the clinic's members are shown under, with how many hold each. `kind` picks whose:
 * the backend counts real members only when it is not sent, so the members screen always sends it.
 */
export function getMemberTiers(apiBase?: string, kind?: MemberKind) {
  return staffProxyFetch<MemberTierCount[]>(
    `/members/tiers${kind ? `?kind=${kind}` : ""}`,
    { method: "GET" },
    apiBase,
  );
}

export function getAdminMembers() {
  return adminProxyFetch<Member[]>("/members");
}

export function getMember(memberId: string, apiBase?: string) {
  return staffProxyFetch<Member>(
    `/members/${encodeURIComponent(memberId)}`,
    { method: "GET" },
    apiBase,
  );
}

export function deleteMember(memberId: string, apiBase?: string) {
  return staffProxyFetch<{ status: "deleted" }>(
    `/members/${encodeURIComponent(memberId)}`,
    { method: "DELETE" },
    apiBase,
  );
}

/**
 * Editing a member: every field optional, absent meaning unchanged and null clearing where
 * the column allows it. Consent and provenance are not editable — staff cannot consent on a
 * client's behalf, and how a member was collected is a fact about their sign-up.
 */
export interface UpdateMemberInput {
  name?: string;
  phone?: string | null;
  email?: string | null;
  birthDate?: string | null;
  sex?: Member["sex"];
}

export function updateMember(
  memberId: string,
  input: UpdateMemberInput,
  apiBase?: string,
) {
  return staffProxyFetch<Member>(
    `/members/${encodeURIComponent(memberId)}`,
    { method: "PATCH", body: JSON.stringify(input) },
    apiBase,
  );
}

export function getTreatments() {
  return getCurrentClinic().then((clinic) => clinic.treatments ?? []);
}

/**
 * Where a card design change stands. Every count is MEMBERS, so "synced of eligible" is a real
 * ratio. "synced" means the member's cards are all up to date on the server since the last change;
 * it says nothing about the phone having received it.
 */
export interface TemplateRefreshStatus {
  eligible: number;
  lastChange: { at: string; by: string | null; cardsAtSave: number } | null;
  syncedSince: number;
  failedSince: number;
}

export function getTemplateRefreshStatus() {
  return staffProxyFetch<TemplateRefreshStatus>("/templates/refresh-status", {
    method: "GET",
  });
}

/** One treatment as the centre manages it in My center. Old rows can have no price. */
export interface ManagedTreatment {
  id: string;
  name: string;
  priceEuro: number | null;
  points: number;
  categoryId: string | null;
  /** The centre's Prize (Y/N) answer; null or absent when it never said. */
  prize?: boolean | null;
}

export interface TreatmentCatalogue {
  /** True when treatments come from the catalogue: a category is required and cents are allowed. */
  usesCatalogue: boolean;
  /**
   * True when the centre marks which treatments can be a prize. Only then is the choice offered:
   * marking one treatment at a centre that does not would switch the filter on for the rest.
   */
  usesPrize?: boolean;
  items: ManagedTreatment[];
  /**
   * The centre's retail products (name and price, retail category). Listed beside the treatments,
   * never among them (a programme centre's visit panel lists them from its catalogue). Absent
   * from a backend that predates them.
   */
  products?: ManagedTreatment[];
}

export interface TreatmentCategory {
  id: string;
  label: string;
}

/** `priceEuro` is always a number, never a string; the backend rejects anything else. */
export interface CreateTreatmentInput {
  name: string;
  priceEuro: number;
  categoryId?: string;
  prize?: boolean;
}

export type UpdateTreatmentInput = Partial<CreateTreatmentInput>;

/** The signed-in centre's treatments, through the session-scoped proxy. No mock fallback: these are writes' source of truth. */
export function getTreatmentCatalogue() {
  return staffProxyFetch<TreatmentCatalogue>("/treatments", { method: "GET" });
}

export function getTreatmentCategories() {
  return staffProxyFetch<TreatmentCategory[]>("/treatments/categories", {
    method: "GET",
  });
}

export function createTreatment(input: CreateTreatmentInput) {
  return staffProxyFetch<ManagedTreatment>("/treatments", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateTreatment(id: string, input: UpdateTreatmentInput) {
  return staffProxyFetch<ManagedTreatment>(
    `/treatments/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  );
}

export function deleteTreatment(id: string) {
  return staffProxyFetch<{ status: "deleted" }>(
    `/treatments/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    },
  );
}

/**
 * Credits a member, exactly once.
 *
 * `idempotencyKey` is REQUIRED and must be minted by the caller. That is the whole
 * mechanism: the backend rejects a second movement carrying a key it has already seen,
 * so the key has to be stable across retries of the SAME credit. A key generated here —
 * or server-side in the route handler, which is what it used to do — is different on
 * every attempt, which does not merely fail to prevent double-crediting: it guarantees
 * it, because the one signal the guard relies on is destroyed before the request leaves.
 *
 * Callers mint one when the operation begins and keep it until that operation succeeds.
 */
export function creditMember(
  memberId: string,
  points: number,
  label: string,
  options: { idempotencyKey: string; referralCode?: string },
  apiBase?: string,
) {
  return staffProxyFetch<Member>(
    `/members/${encodeURIComponent(memberId)}/points`,
    {
      method: "POST",
      body: JSON.stringify({
        points,
        label,
        referralCode: options.referralCode,
        idempotencyKey: options.idempotencyKey,
      }),
    },
    apiBase,
  );
}

/** A key for one credit attempt. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function lookupMemberByWalletCode(code: string) {
  return staffProxyFetch<Member>(
    `/members/lookup?code=${encodeURIComponent(code)}`,
    {
      method: "GET",
    },
  );
}

export function getDashboardOverview() {
  // Empty, not sample data: the month-scoped fields are left out on purpose so the page shows
  // "—" instead of a figure nobody recorded.
  const fallback: DashboardOverview = {
    activeMembers: 0,
    pointsIssuedThisMonth: 0,
    walletAdds: 0,
    recentActivity: [],
  };

  return withMockFallback(
    () => apiFetch<DashboardOverview>("/v1/dashboard/overview"),
    fallback,
  );
}

export function getClinics(
  params: {
    q?: string;
    limit?: number;
    offset?: number;
    status?: "active" | "setup";
  } = {},
) {
  const query = new URLSearchParams();

  if (params.q) query.set("q", params.q);
  if (params.status) query.set("status", params.status);
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  if (params.offset !== undefined) query.set("offset", String(params.offset));

  return adminProxyFetch<Clinic[]>(
    `/clinics${query.toString() ? `?${query}` : ""}`,
  );
}

export function getCurrentClinic() {
  return staffProxyFetch<Clinic>("/clinic", { method: "GET" });
}

/**
 * The centre's own details, as Settings › Información del centro edits them. The commercial name,
 * address and postal code are required and cannot be emptied; the billing fields are optional and
 * an empty string clears one (null on the backend).
 */
export interface ClinicInfoPatch {
  name: string;
  addressLine: string;
  pincode: string;
  billingName?: string | null;
  billingTaxId?: string | null;
  billingEmail?: string | null;
  billingAddressLine?: string | null;
  billingPostalCode?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
}

/**
 * Saves the signed-in clinic's own details and billing information.
 *
 * Goes through this app's `/api/staff/clinic` handler, which checks the clinic-edit permission,
 * scopes the clinic from the session and strips credential setup URLs from the response — so the
 * browser cannot edit another clinic and never sees a setup link.
 */
export function saveCurrentClinicInfo(patch: ClinicInfoPatch) {
  return staffProxyFetch<Clinic>("/clinic", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/** The billing details onboarding collects. An empty string clears a field (null on the backend). */
export type ClinicBillingPatch = Partial<
  Record<
    | "billingName"
    | "billingTaxId"
    | "billingEmail"
    | "billingAddressLine"
    | "billingPostalCode",
    string
  >
>;

/** Saves a centre's billing details during onboarding (admin session). */
export function saveClinicBilling(clinicId: string, patch: ClinicBillingPatch) {
  return adminProxyFetch<Clinic>(`/clinics/${encodeURIComponent(clinicId)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function getClinic(clinicId: string) {
  return adminProxyFetch<Clinic>(`/clinics/${encodeURIComponent(clinicId)}`);
}

export interface CreateClinicUserInput {
  name?: string;
  email: string;
  permissions: Permission[];
}

export interface ClinicUserMutationResponse {
  user: ClinicUser;
  setupUrl?: string;
  setupTokenExpiresAt?: string;
  emailSent?: boolean;
}

export function createClinicUser(
  clinicId: string,
  input: CreateClinicUserInput,
) {
  return staffProxyFetch<ClinicUserMutationResponse>(
    `/clinics/${encodeURIComponent(clinicId)}/users`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function updateClinicUser(
  clinicId: string,
  userId: string,
  input: Partial<Pick<CreateClinicUserInput, "name" | "permissions">>,
) {
  return staffProxyFetch<ClinicUserMutationResponse>(
    `/clinics/${encodeURIComponent(clinicId)}/users/${encodeURIComponent(userId)}`,
    { method: "PUT", body: JSON.stringify(input) },
  );
}

export function deleteClinicUser(clinicId: string, userId: string) {
  return staffProxyFetch<void>(
    `/clinics/${encodeURIComponent(clinicId)}/users/${encodeURIComponent(userId)}`,
    { method: "DELETE" },
  );
}

export function getWalletInfrastructure() {
  const fallback: WalletInfrastructure = {
    appleCertificateExpiresAt: "2027-02-14T00:00:00.000Z",
    appleEnabled,
    googlePublishingStatus: "demo",
    recentErrors: [
      { provider: "google", count: 2, label: "Errores al guardar enlaces" },
      { provider: "apple", count: 0, label: "Errores al crear pases" },
    ],
  };

  return withMockFallback(
    () => apiFetch<WalletInfrastructure>("/v1/admin/wallet"),
    fallback,
  );
}

export async function getPlatformOverview(): Promise<PlatformOverview> {
  const wallet = await getWalletInfrastructure();

  return withMockFallback(
    () => apiFetch<PlatformOverview>("/v1/admin/overview"),
    {
      totalClinics: mockClinics.length,
      totalMembers: mockClinics.reduce(
        (total, clinic) => total + clinic.members,
        0,
      ),
      wallet,
    },
  );
}

export function canShowAction(role: Role, allowed: Role[]) {
  return allowed.includes(role);
}
// --- Public membership sign-up ---------------------------------------------------------
//
// Nothing below is wrapped in withMockFallback, and that is the point. That helper returns
// fabricated data when a request fails for any reason other than an HTTP status — a missing
// NEXT_PUBLIC_VOONE_API_URL, or the backend simply being down. For a read on a mocked
// dashboard that is a convenience; for a sign-up it would tell a clinic the member was
// registered while persisting nothing. These throw instead, and the form renders the failure.

export interface PublicClinicTemplate {
  programName: string;
  hexBackgroundColor: string;
  logoUrl: string | null;
  heroImageUrl: string | null;
  pointsLabel: string;
  tierLabel: string;
  benefitsText: string;
  infoText: string;
}

export interface PublicClinic {
  slug: string;
  name: string;
  privacyPolicyVersion: string;
  template: PublicClinicTemplate;
}

export interface MembershipSignupInput {
  name: string;
  /**
   * Sent exactly as typed, NOT pre-normalized. Member.phoneRaw preserves the original so a
   * future change to the normalization rules is a backfill rather than data loss; the
   * backend canonicalizes and is the authority.
   */
  phone: string;
  /** Optional additional contact. The phone is the identity. */
  email?: string;
  /** Full date of birth as YYYY-MM-DD. */
  birthDate?: string;
  /** Deprecated fallback accepted for older clients. */
  birthYear?: number;
  /** Self-declared. "prefiero_no_decirlo" is a real answer, not an absent field. */
  sex?: "mujer" | "hombre" | "otro" | "prefiero_no_decirlo";
  consentMarketing: boolean;
  /** The person's own acceptance of the processing of their data; the backend refuses without it. */
  acceptedPrivacy: boolean;
  /** Omitted for the public form, which the backend reads as a QR sign-up. */
  consentSource?: "qr_signup" | "staff_entry";
  /**
   * Code of the member who recommended this one. Optional; the backend ignores an unknown code
   * silently. Only send a value that passed normalizeReferralCode.
   */
  referredByCode?: string;
}

/** Branding for a clinic's public sign-up page. Throws ApiError(404) for an unknown slug. */
export async function getPublicClinic(slug: string) {
  const { clinic } = await apiFetch<{ clinic: PublicClinic }>(
    `/v1/clinics/${encodeURIComponent(slug)}`,
  );

  return clinic;
}

/** One line of a tier on the club page; `badge` says it is new or better than the tier below. */
export interface PublicClubBenefit {
  text: string;
  badge?: "new" | "up";
}

export interface PublicClubTier {
  key: string;
  label: string;
  benefits: PublicClubBenefit[];
}

export interface PublicClubStep {
  title: string;
  detail: string;
  label: string;
  mark: string | null;
}

export interface PublicClubLadderGroup {
  tierKey: string;
  tierLabel: string;
  steps: PublicClubStep[];
}

/** What a clinic's live programme gives a client, as the public club page reads it. */
export interface PublicClub {
  tiers: PublicClubTier[];
  ladder: PublicClubLadderGroup[];
  recurring: { every: number; name: string };
  referrals: Array<{ n: number; name: string }>;
  welcome: number;
  /** The same head start in points, the unit the card shows. */
  welcomePoints: number;
}

/** The club page's data. A 404 means no such clinic, or one with no live programme yet. */
export async function getPublicClub(slug: string) {
  return apiFetch<{ clinic: PublicClinic; club: PublicClub }>(
    `/v1/clinics/${encodeURIComponent(slug)}/club`,
  );
}

/**
 * The Stripe checkout for a payment link. The token is the credential and the answer is only a URL;
 * an unknown, expired or used link is a 404 and a clinic that already pays is a 409.
 */
export async function getBillingCheckoutUrl(
  token: string,
  interval: "month" | "year",
): Promise<{ url: string }> {
  return apiFetch<{ url: string }>(
    `/v1/billing/invites/${encodeURIComponent(token)}?interval=${interval}`,
  );
}

/**
 * The base prices (cents, before IVA) a payment link's clinic will be charged, per interval; null
 * for one the backend could not tell. Has its own rate limit, separate from the checkout's; the
 * payment page asks once per render and never retries. Unknown, expired or used link: 404. Takes an
 * optional signal so a slow backend cannot hold the page.
 */
export async function getBillingInvitePrices(
  token: string,
  signal?: AbortSignal,
): Promise<{ MONTH: number | null; YEAR: number | null }> {
  return apiFetch<{ MONTH: number | null; YEAR: number | null }>(
    `/v1/billing/invites/${encodeURIComponent(token)}/prices`,
    { cache: "no-store", signal },
  );
}

// --- Public rating page (/opina/<token>) ----------------------------------------------------
//
// The review request's link. No login: the token in the link is the key, and it opens one
// member's one request. Like the sign-up above, nothing here falls back to mock data.

/**
 * What the page asks after the stars: GOOGLE (5 stars, the clinic has a Google link) shows a
 * prominent button to Google; NONE does not. FORM is what an older backend sent for 1-3 stars.
 */
export type FeedbackDestination = "GOOGLE" | "FORM" | "NONE";

export interface RatingOutcome {
  rating: number;
  destination: FeedbackDestination;
  /** The Google link for the prominent button; null unless destination is GOOGLE. */
  url: string | null;
  /** The clinic's Google link, offered after any rating (Google's policy). */
  googleUrl: string | null;
  /** Whether the page asks for a written comment (1-4 stars). Absent from an older backend. */
  asksComment?: boolean;
  /** The comment already left on this link. */
  comment?: string | null;
}

export interface RatingPageData {
  clinic: { name: string; logoUrl: string | null; color: string | null };
  /** Set once the link was rated. */
  outcome: RatingOutcome | null;
}

const reviewFeedbackPath = (token: string) =>
  `/v1/review-feedback/${encodeURIComponent(token)}`;

/** The page's data, read on the server. Throws ApiError(404) for an unknown link. */
export async function getRatingPage(token: string) {
  return apiFetch<RatingPageData>(reviewFeedbackPath(token), {
    cache: "no-store",
  });
}

/** Saves the stars (again, if the client changes them) and answers where they lead. */
export async function submitRating(token: string, rating: number) {
  return apiFetch<RatingOutcome>(`${reviewFeedbackPath(token)}/rating`, {
    method: "POST",
    body: JSON.stringify({ rating }),
  });
}

/** Saves what the client wrote under 1-4 stars (blank clears it). */
export async function submitRatingComment(token: string, comment: string) {
  return apiFetch<RatingOutcome>(`${reviewFeedbackPath(token)}/comment`, {
    method: "POST",
    body: JSON.stringify({ comment }),
  });
}

/**
 * Records that the page sent the client on to Google or the form. Sent as the page leaves, so it
 * is a body-less beacon: a request with no JSON body needs no CORS preflight to get out in time.
 * Best effort; losing one only leaves a "No" in the clinic's list.
 */
export function recordRatingClick(token: string, target: "google" | "form") {
  const baseUrl = process.env.NEXT_PUBLIC_VOONE_API_URL;

  if (!baseUrl) return;

  const url = `${baseUrl.replace(/\/$/, "")}${reviewFeedbackPath(token)}/click/${target}`;

  try {
    if (navigator.sendBeacon?.(url)) return;
  } catch {
    // Some browsers refuse a beacon (size, policy); the fetch below covers them.
  }

  void fetch(url, { method: "POST", keepalive: true, mode: "no-cors" }).catch(
    () => undefined,
  );
}

/**
 * Registers a member of a clinic.
 *
 * Idempotent per clinic: submitting a number that is already a member returns the same
 * response as a new one. The backend deliberately makes the two indistinguishable, so there
 * is nothing here to branch on and nothing to report back beyond success.
 */
/**
 * `wallet` comes back ONLY when the member was newly created.
 *
 * Its absence is the answer for a number that is already a member, and it is deliberate
 * rather than an error: handing a pass to whoever typed the number would give a stranger
 * that member's name and points. So the confirmation screen must treat "no token" as a
 * normal outcome and say something sensible, not retry or complain.
 */
export async function signUpMember(slug: string, input: MembershipSignupInput) {
  return apiFetch<{ status: "ok"; wallet?: MemberPassWallet }>(
    `/v1/clinics/${encodeURIComponent(slug)}/members`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

/**
 * Where the browser exchanges a claim for the pass.
 *
 * Built against the API origin rather than this app's, because the endpoint is public
 * and served by the backend — the member's phone fetches it directly, with the token as
 * the only authorisation.
 */
export function passClaimUrl(claimToken: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_VOONE_API_URL;

  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_VOONE_API_URL is not configured");
  }

  return `${baseUrl.replace(/\/$/, "")}/v1/pass-claims/${encodeURIComponent(claimToken)}`;
}

/**
 * Registers a TEST member (owner or manager only: the route hard-sets `isTest` and answers 403
 * to anyone else). Phone and email are the tester's own; birth date, sex and a referral code are
 * optional.
 *
 * Consent is not an input: the backend creates a test member with consentMarketing true (the
 * tester consents for themselves, so sends and automations can be tried on them), and the route
 * strips any consent field the browser sends. A real client's consent only comes from the
 * public form.
 */
export async function addMemberAsStaff(input: {
  name: string;
  phone: string;
  email: string;
  birthDate?: string;
  sex?: NonNullable<Member["sex"]>;
  referralCode?: string;
}) {
  // No clinic argument: the route handler takes it from the session, so a signed-in member
  // of one clinic cannot enrol someone into another. consent and its source are set
  // by the backend, never taken from the caller.
  return staffProxyFetch<StaffMemberPassResult>("/members", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export interface MemberPassLinkResult {
  addToWalletUrl: string;
  /** Test mode while Google Wallet is in demo mode: only the Apple pass was issued. */
  googlePreview?: boolean;
}

/** The link a member opens to add their card again, for reception to show as a QR. */
export function getMemberPassLink(memberId: string, apiBase?: string) {
  return staffProxyFetch<MemberPassLinkResult>(
    `/members/${encodeURIComponent(memberId)}/pass`,
    { method: "POST" },
    apiBase,
  );
}

export function sendMemberPassEmail(memberId: string) {
  return staffProxyFetch<SendMemberPassEmailResult>(
    `/members/${encodeURIComponent(memberId)}/pass/email`,
    { method: "POST" },
  );
}

// --- Clinic provisioning ---------------------------------------------------------------

export interface ProvisionClinicInput {
  slug?: string;
  name: string;
  addressLine: string;
  pincode: string;
  ownerName?: string;
  ownerEmail?: string;
  contactPhone?: string;
  contactEmail?: string;
  presetId: string;
  programName: string;
  hexBackgroundColor?: string;
  logoUrl?: string;
  logoOnDarkUrl?: string;
  heroImageUrl?: string;
  websiteUrl?: string;
  appointmentUrl?: string;
  appLinkText?: string;
  appLinkDescription?: string;
  pointsLabel?: string;
  tierLabel?: string;
  benefitsText?: string;
  infoText?: string;
  /** Further wallet buttons beside the main one. */
  extraButtons?: Array<{ label: string; url: string }>;
  treatments?: TemplateTreatmentInput[];
}

export interface ProvisionedClinic {
  clinic: {
    id: string;
    slug: string;
    name: string;
    isActive: boolean;
    privacyPolicyVersion: string;
  };
  template: {
    id: string;
    programName: string;
    hexBackgroundColor: string;
    status: string;
  };
  onboardingCredentials?: {
    email: string;
    setupUrl: string;
    setupTokenExpiresAt: string;
    hasPassword: boolean;
  };
  /** Set when the Google Wallet card could not be created yet. */
  walletWarning?: "google_pending";
  /** Spanish text from the server explaining `walletWarning`. */
  walletWarningMessage?: string;
}

/**
 * Creates a clinic and its template.
 *
 * Through this app's own server, so the write carries STAFF_API_KEY without the browser
 * holding it and the voone_admin check happens where a client cannot skip it. No mock
 * fallback: onboarding a clinic that was never created is the worst possible thing to
 * report as success, since the next step is printing a poster for it.
 */
export async function provisionClinic(input: ProvisionClinicInput) {
  return adminProxyFetch<ProvisionedClinic>("/clinics", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
