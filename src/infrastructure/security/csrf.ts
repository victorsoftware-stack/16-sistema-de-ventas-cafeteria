import { AppError } from "@/domain/errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function normalizeHost(value: string | null): string | null {
  if (!value) return null;
  return value.trim().toLowerCase();
}

/**
 * OWASP A08 / CSRF defense-in-depth:
 * Verifies that state-changing requests originate from the same host (or configured app origin).
 */
export function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    // Allow non-browser / same-site fetch without Origin only if sec-fetch-site isn't cross-site
    const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
      throw new AppError(
        "CSRF_REJECTED",
        "Solicitud cross-site bloqueada por política CSRF.",
        403
      );
    }
    return;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    throw new AppError("CSRF_REJECTED", "Cabecera Origin inválida.", 403);
  }

  const allowedHosts = new Set<string>();
  const reqHost =
    normalizeHost(request.headers.get("x-forwarded-host")) ??
    normalizeHost(request.headers.get("host"));
  if (reqHost) allowedHosts.add(reqHost);

  try {
    const urlHost = new URL(request.url).host.toLowerCase();
    if (urlHost) allowedHosts.add(urlHost);
  } catch {
    // ignore malformed URL
  }

  if (process.env.NEXT_PUBLIC_APP_URL) {
    try {
      allowedHosts.add(new URL(process.env.NEXT_PUBLIC_APP_URL).host.toLowerCase());
    } catch {
      // ignore
    }
  }

  if (process.env.VERCEL_URL) {
    allowedHosts.add(process.env.VERCEL_URL.toLowerCase());
  }

  if (!allowedHosts.has(originHost)) {
    throw new AppError(
      "CSRF_REJECTED",
      "Origen cross-site no autorizado para esta operación.",
      403
    );
  }
}
