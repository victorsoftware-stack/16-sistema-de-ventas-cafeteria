import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { AppError } from "@/domain/errors";
import { assertPermission, type PermissionAction } from "@/domain/rules";
import type { SessionUser, UserRole } from "@/domain/types";

export const SESSION_COOKIE_NAME = "esquina_tinto_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8; // 8-hour shift

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET must be configured with at least 16 characters.");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    username: user.username,
    fullName: user.fullName,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    const id = Number(payload.sub);
    const username = typeof payload.username === "string" ? payload.username : null;
    const fullName = typeof payload.fullName === "string" ? payload.fullName : null;
    const role =
      payload.role === "ADMIN" || payload.role === "CAJERO"
        ? (payload.role as UserRole)
        : null;

    if (!Number.isInteger(id) || id <= 0 || !username || !fullName || !role) {
      return null;
    }

    return { id, username, fullName, role };
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export async function setSessionCookie(user: SessionUser): Promise<string> {
  const token = await createSessionToken(user);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return token;
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    ...getSessionCookieOptions(),
    maxAge: 0,
  });
}

export async function getServerSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getServerSession();
  if (!session) {
    throw new AppError("UNAUTHORIZED", "Debes iniciar sesión para continuar.", 401);
  }
  return session;
}

export async function requirePermission(action: PermissionAction): Promise<SessionUser> {
  const session = await requireSession();
  assertPermission(session.role, action);
  return session;
}
