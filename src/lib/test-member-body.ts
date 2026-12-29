import { z } from "zod";

/**
 * The only member fields a browser may send through the Next proxies. Pure and free of
 * `server-only`, so the rules are unit-tested; the route handlers (which may export nothing but
 * HTTP methods) call these.
 */

/** `UpdateMemberInput`'s keys (api-client.ts). `isTest` is deliberately not one of them. */
const MEMBER_PATCH_KEYS = ["name", "phone", "email", "birthDate", "sex"] as const;

/**
 * The part of a member PATCH body that may reach the backend, or null when the body is not a plain
 * object. Everything else is dropped, `isTest` included: the flag is set once, at creation, by
 * `testMemberBody`, and the generic edit must never flip a member between real and test. Own
 * properties only, so a prototype cannot smuggle a key in.
 */
export const pickMemberPatch = (body: unknown): Record<string, unknown> | null => {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return null;
  }

  const picked: Record<string, unknown> = {};

  for (const key of MEMBER_PATCH_KEYS) {
    if (Object.hasOwn(body, key)) {
      picked[key] = (body as Record<string, unknown>)[key];
    }
  }

  return picked;
};

/**
 * What the "add a test member" form may send. Unknown keys are stripped by the parse (so an
 * `isTest` from the browser is discarded, not read). The backend validates every value and
 * answers in the Spanish copy the form shows.
 */
export const testMemberSchema = z.object({
  name: z.string(),
  email: z.string(),
  phone: z.string().optional(),
  birthDate: z.string().optional(),
  sex: z.enum(["mujer", "hombre", "otro", "prefiero_no_decirlo"]).optional(),
  referralCode: z.string().optional(),
});

export type TestMemberInput = z.infer<typeof testMemberSchema>;

/**
 * The body sent to `POST /clinics/:slug/members/pass` for a test member: the parsed fields,
 * built field by field (a key the client invents must not reach the backend just because it was
 * in the payload), blank optionals left out, and `isTest: true` set here and never read from the
 * input.
 */
export const testMemberBody = (parsed: TestMemberInput) => ({
  name: parsed.name,
  email: parsed.email,
  phone: parsed.phone || undefined,
  birthDate: parsed.birthDate || undefined,
  sex: parsed.sex,
  referralCode: parsed.referralCode || undefined,
  isTest: true as const,
});
