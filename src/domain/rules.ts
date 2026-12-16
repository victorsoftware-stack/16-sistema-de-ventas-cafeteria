import { AppError } from "./errors";
import type { UserRole } from "./types";

export type PermissionAction =
  | "pos:sell"
  | "pos:void_sale"
  | "inventory:read"
  | "inventory:write"
  | "cash:read"
  | "cash:manage"
  | "reports:read"
  | "audit:read";

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<PermissionAction>> = {
  ADMIN: new Set<PermissionAction>([
    "pos:sell",
    "pos:void_sale",
    "inventory:read",
    "inventory:write",
    "cash:read",
    "cash:manage",
    "reports:read",
    "audit:read",
  ]),
  CAJERO: new Set<PermissionAction>([
    "pos:sell",
    "inventory:read",
    "cash:read",
    "cash:manage",
    "reports:read",
  ]),
};

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

export function assertPermission(role: UserRole, action: PermissionAction): void {
  if (!hasPermission(role, action)) {
    throw new AppError(
      "FORBIDDEN",
      "No tienes permisos suficientes para realizar esta operación.",
      403
    );
  }
}

export function assertAgeVerificationIfNeeded(
  items: Array<{ name: string; requiresAgeCheck: boolean }>,
  ageVerified: boolean
): void {
  const restricted = items.filter((i) => i.requiresAgeCheck);
  if (restricted.length > 0 && !ageVerified) {
    const names = restricted.map((r) => r.name).join(", ");
    throw new AppError(
      "AGE_VERIFICATION_REQUIRED",
      `Venta restringida (+18): debes confirmar mayoría de edad del cliente para vender ${names}.`,
      400
    );
  }
}

export function assertStockAvailable(
  requestedQty: number,
  availableStock: number,
  productName: string
): void {
  if (requestedQty > availableStock) {
    throw new AppError(
      "INSUFFICIENT_STOCK",
      `Stock insuficiente para "${productName}". Disponible: ${availableStock}, solicitado: ${requestedQty}.`,
      409
    );
  }
}

const ALLOWED_EXTERNAL_IMAGE_HOSTS = new Set([
  "images.unsplash.com",
  "res.cloudinary.com",
]);

const PRIVATE_OR_METADATA_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
  /\.local$/i,
  /\.internal$/i,
  /metadata\.google\.internal$/i,
];

/**
 * OWASP A10 (SSRF) + A03 (XSS via javascript:/data: URLs):
 * Only allows clean local `/images/...` paths or explicit HTTPS allowlisted image hosts.
 */
export function validateSafeImageUrl(input: string | null | undefined): string | null {
  if (input === null || input === undefined) return null;
  const trimmed = input.trim();
  if (trimmed === "") return null;

  // Reject path traversal or protocol-relative URLs
  if (trimmed.startsWith("//") || trimmed.includes("..")) {
    throw new AppError("SSRF_REJECTED", "URL de imagen no permitida.", 400);
  }

  // Allow safe local relative asset paths
  if (trimmed.startsWith("/images/")) {
    if (!/^\/images\/[a-zA-Z0-9._/-]+$/.test(trimmed)) {
      throw new AppError("SSRF_REJECTED", "Ruta de imagen local inválida.", 400);
    }
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError("SSRF_REJECTED", "URL de imagen inválida.", 400);
  }

  if (parsed.protocol !== "https:") {
    throw new AppError(
      "SSRF_REJECTED",
      "Solo se permiten imágenes HTTPS de dominios autorizados o rutas /images/.",
      400
    );
  }

  const hostname = parsed.hostname.toLowerCase();
  if (PRIVATE_OR_METADATA_HOST_PATTERNS.some((pattern) => pattern.test(hostname))) {
    throw new AppError(
      "SSRF_REJECTED",
      "Acceso a direcciones internas o privadas bloqueado por seguridad.",
      400
    );
  }

  if (!ALLOWED_EXTERNAL_IMAGE_HOSTS.has(hostname)) {
    throw new AppError(
      "SSRF_REJECTED",
      `Dominio de imagen no autorizado (${hostname}).`,
      400
    );
  }

  return parsed.toString();
}

/**
 * Strips potentially dangerous HTML/script control characters from free-text inputs (defense in depth).
 */
export function sanitizePlainText(value: string, maxLength = 250): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLength);
}
