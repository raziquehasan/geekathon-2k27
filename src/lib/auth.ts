import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { ApiError, sameOrigin } from "./http";

const cookieName = "geekathon_admin";
const issuer = "geekathon-2k27";
const audience = "geekathon-admin";
const sessionLifetime = 60 * 60 * 8;

function secret() {
  const value = process.env.JWT_SECRET ?? "";
  return Buffer.byteLength(value) >= 32 ? new TextEncoder().encode(value) : null;
}

export function adminEmail() {
  return process.env.ADMIN_EMAIL?.trim().toLowerCase();
}

export function canSignAdminSession() {
  return Boolean(adminEmail() && secret());
}

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

export async function getAdminSession(): Promise<boolean> {
  const token = (await cookies()).get(cookieName)?.value;
  const key = secret();
  const email = adminEmail();
  if (!token || !key || !email) return false;
  try {
    const { payload } = await jwtVerify(token, key, { issuer, audience, algorithms: ["HS256"] });
    return payload.sub === email;
  } catch {
    return false;
  }
}

export async function setAdminSession(email: string) {
  const key = secret();
  if (!key) throw new ApiError(503, "Administrator access needs to be configured.");
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(email)
    .setIssuedAt()
    .setExpirationTime(`${sessionLifetime}s`)
    .sign(key);
  (await cookies()).set(cookieName, token, { ...cookieOptions, maxAge: sessionLifetime });
}

export async function clearAdminSession() {
  (await cookies()).set(cookieName, "", { ...cookieOptions, maxAge: 0 });
}

export async function requireAdmin(request: Request) {
  if (request.method !== "GET" && request.method !== "HEAD") sameOrigin(request);
  if (!(await getAdminSession())) throw new ApiError(401, "Sign in to access the admin dashboard.");
}
