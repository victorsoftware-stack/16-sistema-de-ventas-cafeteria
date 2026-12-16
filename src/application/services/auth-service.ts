import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { AppError } from "@/domain/errors";
import type { SessionUser, UserRole } from "@/domain/types";
import { recordAuditLog } from "@/infrastructure/security/audit";
import { hashPassword, verifyPassword } from "@/infrastructure/security/password";
import {
  clearRateLimitKey,
  peekRateLimit,
  recordRateLimitHit,
} from "@/infrastructure/security/rate-limit";

const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS_PER_ACCOUNT = 5;
const MAX_ATTEMPTS_PER_IP = 15;

// Precomputed dummy scrypt hash to keep response time uniform when user does not exist (OWASP A07)
const DUMMY_HASH = hashPassword("dummy-timing-shield-la-esquina-del-tinto");

export async function authenticateUser(params: {
  username: string;
  password: string;
  ipAddress: string;
}): Promise<SessionUser> {
  const username = params.username.trim().toLowerCase();
  const ip = params.ipAddress || "127.0.0.1";

  const ipKey = `login:ip:${ip}`;
  const acctKey = `login:acct:${ip}:${username}`;
  const ipLimit = peekRateLimit(ipKey, MAX_ATTEMPTS_PER_IP, LOGIN_WINDOW_MS);
  const accountLimit = peekRateLimit(acctKey, MAX_ATTEMPTS_PER_ACCOUNT, LOGIN_WINDOW_MS);

  if (!ipLimit.allowed || !accountLimit.allowed) {
    const retryAfter = Math.max(ipLimit.retryAfterSeconds, accountLimit.retryAfterSeconds);
    await recordAuditLog({
      actorUsername: username,
      action: "SECURITY_RATE_LIMITED",
      entityType: "AUTH",
      ipAddress: ip,
      metadata: { retryAfterSeconds: retryAfter },
    });
    throw new AppError(
      "RATE_LIMITED",
      `Demasiados intentos de ingreso. Intenta nuevamente en ${retryAfter} segundos.`,
      429
    );
  }

  const db = getDb();
  const found = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      role: users.role,
      passwordHash: users.passwordHash,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  const user = found[0];
  const validPassword = user
    ? verifyPassword(params.password, user.passwordHash)
    : verifyPassword(params.password, DUMMY_HASH) && false;

  if (!user || !user.isActive || !validPassword) {
    recordRateLimitHit(ipKey, LOGIN_WINDOW_MS);
    recordRateLimitHit(acctKey, LOGIN_WINDOW_MS);
    await recordAuditLog({
      actorId: user?.id ?? null,
      actorUsername: username,
      action: "AUTH_LOGIN_FAILED",
      entityType: "AUTH",
      ipAddress: ip,
      metadata: { reason: "INVALID_CREDENTIALS" },
    });
    // OWASP A07: Identical message regardless of whether username or password failed
    throw new AppError("UNAUTHORIZED", "Usuario o contraseña incorrectos.", 401);
  }

  clearRateLimitKey(acctKey);

  const sessionUser: SessionUser = {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role as UserRole,
  };

  await recordAuditLog({
    actorId: sessionUser.id,
    actorUsername: sessionUser.username,
    action: "AUTH_LOGIN_SUCCESS",
    entityType: "AUTH",
    entityId: sessionUser.id,
    ipAddress: ip,
    metadata: { role: sessionUser.role },
  });

  return sessionUser;
}
