import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

/**
 * OWASP A02: Password hashing using Node.js native scrypt with 16-byte random salt.
 */
export function hashPassword(plainPassword: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(plainPassword, salt, KEY_LENGTH, SCRYPT_PARAMS).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/**
 * OWASP A02/A07: Constant-time password verification to prevent timing side channels.
 */
export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const derivedBuf = scryptSync(plainPassword, salt, KEY_LENGTH, SCRYPT_PARAMS);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(derivedBuf, expectedBuf);
}
