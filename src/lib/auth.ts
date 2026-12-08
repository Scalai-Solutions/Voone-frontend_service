import { timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";
import { getServerSession, type NextAuthOptions, type User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import {
  ALL_ROLES,
  type Permission,
  type Role,
  type VooneSession,
} from "@/lib/auth-shared";
import { DEV_SEED_CLINIC, envLoginClinic } from "@/lib/dev-auth-clinic";
import { SANDBOX_COOKIE_NAME, verifySandboxCookie } from "@/lib/sandbox-cookie";
import { overlaySandbox } from "@/lib/sandbox-session";
export {
  PERMISSIONS,
  hasPermission,
  hasRole,
  isDashboardRole,
  type Permission,
  type Role,
  type VooneSession,
} from "@/lib/auth-shared";

export function isAuthEnabled() {
  return process.env.AUTH_ENABLED === "true";
}

function parseRole(value: string | undefined): Role {
  return value && ALL_ROLES.includes(value as Role) ? (value as Role) : "owner";
}

function roleForLocalAccount(value: string | undefined): Role | undefined {
  if (value === "client.voone.ai") return "owner";
  if (value === "admin.voone.ai") return "voone_admin";
  return undefined;
}

export async function getMockSession(): Promise<VooneSession> {
  const cookieStore = await cookies();
  const localAccount = cookieStore.get("voone-local-account")?.value;
  const role =
    roleForLocalAccount(localAccount) ??
    parseRole(cookieStore.get("voone-dev-role")?.value);

  return {
    userId: localAccount ?? "dev-user-001",
    role,
    permissions: [],
    // Both match the backend seed, so a dashboard running against a freshly seeded
    // backend can add members, write its template and render its QR with no configuration.
    // The id has to be the real one: template writes are scoped by clinic id, and a
    // placeholder here meant every one of them failed — silently, while the API client
    // still fell back to mock data on error.
    clinicId: DEV_SEED_CLINIC.clinicId,
    clinicSlug: DEV_SEED_CLINIC.clinicSlug,
    name:
      role === "voone_admin" ? "Administrador Voone" : "Equipo Clínica Aurea",
  };
}

/**
 * Test mode ("Modo prueba"): the session with the twin as its clinic when the request carries a
 * valid `voone_sandbox` cookie issued to this user for this clinic, otherwise the session as it
 * is. Without NEXTAUTH_SECRET, or with a cookie that fails any check, the session stays on the
 * REAL clinic: this fails closed to the real clinic, never to a twin.
 */
async function withSandboxOverlay(session: VooneSession): Promise<VooneSession> {
  const secret = process.env.NEXTAUTH_SECRET;

  if (!secret) return session;

  // Not wrapped in try/catch: cookies() signals dynamic rendering by throwing during a
  // prerender, and swallowing that would break it. verifySandboxCookie itself never throws.
  const value = (await cookies()).get(SANDBOX_COOKIE_NAME)?.value;
  const payload = verifySandboxCookie(value, secret, Date.now());

  return payload ? overlaySandbox(session, payload) : session;
}

export async function getCurrentSession(): Promise<VooneSession | null> {
  const session = await resolveLoginSession();

  return session ? withSandboxOverlay(session) : null;
}

/** The session as the user logged in, before any test-mode overlay. */
async function resolveLoginSession(): Promise<VooneSession | null> {
  if (!isAuthEnabled()) {
    return getMockSession();
  }

  const session = await getServerSession(authOptions);
  const user = session?.user;

  // A clinic is deliberately NOT required. Voone staff belong to no clinic, so demanding
  // one here made every voone_admin session resolve to null — the admin area rendered its
  // access-denied panel and the provisioning endpoint answered 403 to a valid
  // administrator. Whether a clinic is needed depends on the operation, so that check
  // belongs with the operation: requireStaffSession refuses a clinic-less session, while
  // requireAdminSession does not care.
  if (!user?.role || !user.userId) {
    return null;
  }

  return {
    userId: user.userId,
    role: user.role,
    permissions: user.permissions ?? [],
    clinicId: user.clinicId,
    clinicSlug: user.clinicSlug ?? "",
    name: user.name ?? "Voone user",
    email: user.email ?? undefined,
  };
}

/**
 * Constant-time comparison, so a wrong password cannot be narrowed by timing. Lengths are
 * compared first because timingSafeEqual throws on a mismatch, and a length is not secret.
 */
const secretsMatch = (received: string, expected: string): boolean => {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);

  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * The accounts the credentials provider accepts, from environment variables.
 *
 * Two of them, because one cannot be both: the clinic dashboard requires an owner, manager
 * or staff role, and the admin area requires voone_admin — isDashboardRole excludes it. A
 * single account therefore locked one of the two areas out whichever role it was given.
 *
 * Not per-user authentication: the User model has no password column, so real accounts
 * need a schema change. This is two shared operator logins, and what it fixes is that the
 * browser no longer grants itself a role.
 */
const normalizeLoginIdentifier = (value: string) => {
  const trimmedValue = value.trim().toLowerCase();

  return trimmedValue.includes("@")
    ? trimmedValue
    : trimmedValue.replace(/[\s()-]/g, "");
};

const configuredAccounts = () => {
  const accounts: Array<{
    identifiers: string[];
    password: string;
    user: User;
  }> = [];

  const clinicEmail = process.env.VOONE_DEV_AUTH_EMAIL;
  const clinicPassword = process.env.VOONE_DEV_AUTH_PASSWORD;

  if (clinicEmail && clinicPassword) {
    const clinicIdentifiers = [clinicEmail, process.env.VOONE_DEV_AUTH_PHONE]
      .filter((value): value is string => Boolean(value))
      .map(normalizeLoginIdentifier);

    accounts.push({
      identifiers: clinicIdentifiers,
      password: clinicPassword,
      user: {
        id: "configured-user",
        name: "Usuario Voone",
        email: clinicEmail,
        role: parseRole(process.env.VOONE_DEV_AUTH_ROLE),
        permissions: [],
        // No guessed fallback: every staff call sends this id as x-voone-clinic-id, and a
        // wrong one (the old "clinic-aurea") made every call 403. Needs both
        // VOONE_DEV_AUTH_CLINIC_ID and VOONE_DEV_AUTH_CLINIC_SLUG; see envLoginClinic.
        ...envLoginClinic(process.env),
      },
    });
  }

  const adminEmail = process.env.VOONE_ADMIN_AUTH_EMAIL;
  const adminPassword = process.env.VOONE_ADMIN_AUTH_PASSWORD;

  if (adminEmail && adminPassword) {
    const adminIdentifiers = [adminEmail, process.env.VOONE_ADMIN_AUTH_PHONE]
      .filter((value): value is string => Boolean(value))
      .map(normalizeLoginIdentifier);

    accounts.push({
      identifiers: adminIdentifiers,
      password: adminPassword,
      user: {
        id: "configured-admin",
        name: "Administrador Voone",
        email: adminEmail,
        role: "voone_admin" as Role,
        permissions: [],
        // Deliberately empty: Voone staff belong to no clinic. requireStaffSession refuses
        // a session without one, so an administrator cannot perform a clinic's own writes
        // by accident — which is the correct separation rather than a missing feature.
        clinicId: "",
        clinicSlug: "",
      },
    });
  }

  return accounts;
};

async function authorizeBackendAccount(
  identifier: string,
  password: string,
): Promise<User | null> {
  const base =
    process.env.VOONE_API_URL ?? process.env.NEXT_PUBLIC_VOONE_API_URL;
  const key = process.env.STAFF_API_KEY;

  if (!base || !key) return null;

  const response = await fetch(
    `${base.replace(/\/$/, "")}/v1/auth/credentials`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-voone-staff-key": key,
      },
      body: JSON.stringify({ identifier, password }),
      cache: "no-store",
    },
  ).catch(() => null);

  if (!response?.ok) return null;

  const user = (await response.json()) as User;

  return user;
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Voone credentials",
      credentials: {
        identifier: { label: "Email o teléfono", type: "text" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.identifier || !credentials.password) {
          return null;
        }

        const identifier = normalizeLoginIdentifier(credentials.identifier);

        const backendUser = await authorizeBackendAccount(
          identifier,
          credentials.password,
        );

        if (backendUser) {
          return backendUser;
        }

        const account = configuredAccounts().find(
          (candidate) =>
            candidate.identifiers.includes(identifier) &&
            secretsMatch(credentials.password, candidate.password),
        );

        return account ? account.user : null;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.role = user.role;
        token.permissions = user.permissions;
        token.clinicId = user.clinicId;
        token.clinicSlug = user.clinicSlug;
      }

      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.userId = String(token.userId ?? "");
        session.user.role = parseRole(
          typeof token.role === "string" ? token.role : undefined,
        );
        session.user.permissions = Array.isArray(token.permissions)
          ? token.permissions.filter(
              (permission): permission is Permission =>
                typeof permission === "string",
            )
          : [];
        session.user.clinicId = String(token.clinicId ?? "");
        session.user.clinicSlug = String(token.clinicSlug ?? "");
      }

      return session;
    },
  },
};
