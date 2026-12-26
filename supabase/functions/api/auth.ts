import { createRemoteJWKSet, errors, jwtVerify } from "jose";

// The public keys could not be read, which says nothing about the person's session.
const OUTAGES = ["ERR_JOSE_GENERIC", "ERR_JWKS_TIMEOUT", "ERR_JWKS_INVALID"];

let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

// Null when the request does not come from someone signed in.
export async function userIdOf(request: Request): Promise<string | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  keys ??= createRemoteJWKSet(
    new URL(`${Deno.env.get("SUPABASE_URL")}/auth/v1/.well-known/jwks.json`),
  );
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ["ES256"],
      audience: "authenticated",
    });
    return payload.sub ?? null;
  } catch (error) {
    if (error instanceof errors.JOSEError && !OUTAGES.includes(error.code)) return null;
    throw error;
  }
}
