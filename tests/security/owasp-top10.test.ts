import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import nextConfig, { buildContentSecurityPolicy } from "../../next.config";
import {
  createProductSchema,
  createSaleSchema,
  loginSchema,
  parseWithZod,
  voidSaleSchema,
} from "@/application/validators";
import { AppError, toPublicErrorResponse } from "@/domain/errors";
import {
  assertAgeVerificationIfNeeded,
  assertPermission,
  sanitizePlainText,
  validateSafeImageUrl,
} from "@/domain/rules";
import { redactSensitiveMetadata } from "@/infrastructure/security/audit";
import { assertSameOrigin } from "@/infrastructure/security/csrf";
import { hashPassword, verifyPassword } from "@/infrastructure/security/password";
import { checkRateLimit, resetRateLimitStore } from "@/infrastructure/security/rate-limit";
import {
  createSessionToken,
  getSessionCookieOptions,
  verifySessionToken,
} from "@/infrastructure/security/session";

process.env.AUTH_SECRET =
  process.env.AUTH_SECRET ?? "owasp-test-secret-minimum-32-chars-esquina-del-tinto";

describe("Suite de Seguridad OWASP Top 10 (A01–A10) — La Esquina del Tinto", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  // OWASP A01: Broken Access Control
  describe("OWASP A01 — Broken Access Control", () => {
    it("impide que el rol CAJERO modifique inventario, anule ventas o lea bitácora de auditoría", () => {
      expect(() => assertPermission("CAJERO", "inventory:write")).toThrowError(AppError);
      expect(() => assertPermission("CAJERO", "pos:void_sale")).toThrowError(AppError);
      expect(() => assertPermission("CAJERO", "audit:read")).toThrowError(AppError);

      try {
        assertPermission("CAJERO", "inventory:write");
      } catch (err) {
        expect((err as AppError).statusCode).toBe(403);
        expect((err as AppError).code).toBe("FORBIDDEN");
      }
    });

    it("permite al rol ADMIN todas las operaciones críticas", () => {
      expect(() => assertPermission("ADMIN", "inventory:write")).not.toThrow();
      expect(() => assertPermission("ADMIN", "pos:void_sale")).not.toThrow();
      expect(() => assertPermission("ADMIN", "audit:read")).not.toThrow();
    });

    it("rechaza manipulación de precios o totales enviados por el cliente (Mass Assignment)", () => {
      expect(() =>
        parseWithZod(createSaleSchema, {
          items: [{ productId: 1, quantity: 2, unitPriceCop: 1 }],
          paymentMethod: "EFECTIVO",
          amountReceivedCop: 1000,
        })
      ).toThrowError(AppError);

      expect(() =>
        parseWithZod(createSaleSchema, {
          items: [{ productId: 1, quantity: 1 }],
          paymentMethod: "NEQUI",
          totalCop: 1,
        })
      ).toThrowError(AppError);
    });
  });

  // OWASP A02: Cryptographic Failures
  describe("OWASP A02 — Cryptographic Failures", () => {
    it("genera hashes scrypt con sal única y valida contraseñas en tiempo constante", () => {
      const h1 = hashPassword("ClaveFuerte2026!");
      const h2 = hashPassword("ClaveFuerte2026!");

      expect(h1).toMatch(/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
      expect(h1).not.toBe(h2); // Sal aleatoria distinta
      expect(verifyPassword("ClaveFuerte2026!", h1)).toBe(true);
      expect(verifyPassword("ClaveIncorrecta", h1)).toBe(false);
    });

    it("firma JWT HS256 y rechaza tokens alterados o con algoritmo alg:none", async () => {
      const token = await createSessionToken({
        id: 1,
        username: "cajero",
        fullName: "Valentina Rojas",
        role: "CAJERO",
      });

      const verified = await verifySessionToken(token);
      expect(verified?.username).toBe("cajero");
      expect(verified?.role).toBe("CAJERO");

      // Intentar escalar rol manipulando payload
      const [header, , sig] = token.split(".");
      const forgedPayload = Buffer.from(
        JSON.stringify({ sub: "1", username: "cajero", fullName: "Hack", role: "ADMIN" })
      ).toString("base64url");
      expect(await verifySessionToken(`${header}.${forgedPayload}.${sig}`)).toBeNull();

      // Token sin firma (alg: none)
      const noneHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
        "base64url"
      );
      expect(await verifySessionToken(`${noneHeader}.${forgedPayload}.`)).toBeNull();
    });

    it("configura cookies de sesión con HttpOnly y SameSite=Lax", () => {
      const opts = getSessionCookieOptions();
      expect(opts.httpOnly).toBe(true);
      expect(opts.sameSite).toBe("lax");
      expect(opts.path).toBe("/");
      expect(opts.maxAge).toBeGreaterThan(0);
    });
  });

  // OWASP A03: Injection (SQLi & XSS)
  describe("OWASP A03 — Injection (SQLi y XSS)", () => {
    it("rechaza payloads SQLi y XSS en campos estructurados (username y SKU)", () => {
      expect(() =>
        parseWithZod(loginSchema, {
          username: "admin' OR '1'='1",
          password: "123",
        })
      ).toThrowError(AppError);

      expect(() =>
        parseWithZod(createProductSchema, {
          sku: "<script>alert(1)</script>",
          name: "Pan",
          category: "PANADERIA",
          priceCop: 2000,
          stock: 10,
        })
      ).toThrowError(AppError);
    });

    it("sanitiza caracteres peligrosos HTML/control en textos libres", () => {
      const dirty = "Pan <script>alert('xss')</script>\u0000 rico";
      const clean = sanitizePlainText(dirty);
      expect(clean).not.toContain("<");
      expect(clean).not.toContain(">");
      expect(clean).not.toContain("\u0000");
    });
  });

  // OWASP A04: Insecure Design
  describe("OWASP A04 — Insecure Design", () => {
    it("impone invariantes de negocio: +18 obligatorio en cigarrería, cantidades positivas y motivo al anular", () => {
      expect(() =>
        assertAgeVerificationIfNeeded(
          [{ name: "Cajetilla x20", requiresAgeCheck: true }],
          false
        )
      ).toThrowError(AppError);

      expect(() =>
        parseWithZod(createSaleSchema, {
          items: [{ productId: 1, quantity: -5 }],
          paymentMethod: "EFECTIVO",
        })
      ).toThrowError(AppError);

      expect(() => parseWithZod(voidSaleSchema, { reason: "" })).toThrowError(AppError);
    });
  });

  // OWASP A05: Security Misconfiguration
  describe("OWASP A05 — Security Misconfiguration", () => {
    it("deshabilita X-Powered-By y define todas las cabeceras HTTP de seguridad recomendadas", async () => {
      expect(nextConfig.poweredByHeader).toBe(false);
      const headerEntries = await nextConfig.headers?.();
      expect(headerEntries && headerEntries.length).toBeGreaterThan(0);

      const map = new Map(
        (headerEntries?.[0]?.headers ?? []).map((h) => [h.key.toLowerCase(), h.value])
      );

      expect(map.get("x-frame-options")).toBe("DENY");
      expect(map.get("x-content-type-options")).toBe("nosniff");
      expect(map.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(map.get("permissions-policy")).toContain("camera=()");
      expect(map.get("cross-origin-opener-policy")).toBe("same-origin");

      const prodCsp = buildContentSecurityPolicy(true);
      expect(prodCsp).toContain("default-src 'self'");
      expect(prodCsp).toContain("object-src 'none'");
      expect(prodCsp).toContain("frame-ancestors 'none'");
      expect(prodCsp).not.toContain("unsafe-eval");
    });

    it("nunca expone trazas SQL ni mensajes internos en errores 500", () => {
      const publicErr = toPublicErrorResponse(
        new Error("DETAIL: Key (password_hash) SELECT * FROM users internal stack")
      );
      expect(publicErr.status).toBe(500);
      expect(publicErr.body.code).toBe("INTERNAL_ERROR");
      expect(publicErr.body.error).not.toContain("SELECT");
      expect(publicErr.body.error).not.toContain("password_hash");
    });
  });

  // OWASP A06: Vulnerable and Outdated Components
  describe("OWASP A06 — Vulnerable and Outdated Components", () => {
    it("mantiene lockfile íntegro y runtime Node LTS moderno (>=22)", () => {
      expect(existsSync(path.resolve(process.cwd(), "package-lock.json"))).toBe(true);
      const pkg = JSON.parse(
        readFileSync(path.resolve(process.cwd(), "package.json"), "utf8")
      ) as { engines?: { node?: string } };
      expect(pkg.engines?.node).toBe(">=22.0.0");
    });
  });

  // OWASP A07: Identification and Authentication Failures
  describe("OWASP A07 — Identification & Authentication Failures", () => {
    it("aplica rate limiting contra fuerza bruta y entrega tiempo de reintento", () => {
      const key = "login:acct:192.0.2.55:admin";
      for (let i = 0; i < 5; i++) {
        const res = checkRateLimit(key, 5, 60_000, 1000 + i);
        expect(res.allowed).toBe(true);
      }
      const blocked = checkRateLimit(key, 5, 60_000, 2000);
      expect(blocked.allowed).toBe(false);
      expect(blocked.remaining).toBe(0);
      expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    });
  });

  // OWASP A08: Software and Data Integrity Failures (CSRF)
  describe("OWASP A08 — Data Integrity & CSRF Protection", () => {
    it("permite mutaciones del mismo origen y bloquea solicitudes cross-origin maliciosas", () => {
      const sameOriginReq = new Request("https://la-esquina.vercel.app/api/sales", {
        method: "POST",
        headers: {
          host: "la-esquina.vercel.app",
          origin: "https://la-esquina.vercel.app",
        },
      });
      expect(() => assertSameOrigin(sameOriginReq)).not.toThrow();

      const evilCsrfReq = new Request("https://la-esquina.vercel.app/api/sales", {
        method: "POST",
        headers: {
          host: "la-esquina.vercel.app",
          origin: "https://evil-phishing.example",
        },
      });
      expect(() => assertSameOrigin(evilCsrfReq)).toThrowError(AppError);
      try {
        assertSameOrigin(evilCsrfReq);
      } catch (err) {
        expect((err as AppError).code).toBe("CSRF_REJECTED");
        expect((err as AppError).statusCode).toBe(403);
      }
    });
  });

  // OWASP A09: Security Logging and Monitoring Failures
  describe("OWASP A09 — Security Logging & Redaction", () => {
    it("redacta automáticamente secretos y contraseñas antes de persistir metadatos de auditoría", () => {
      const sanitized = redactSensitiveMetadata({
        receiptNumber: "ET-20261216-ABC123",
        password: "SuperSecretPassword",
        nested: {
          passwordHash: "scrypt$abc$def",
          authToken: "eyJhbGciOi...",
          safeField: "ok",
        },
      }) as Record<string, unknown>;

      expect(sanitized.receiptNumber).toBe("ET-20261216-ABC123");
      expect(sanitized.password).toBe("[REDACTED]");
      expect((sanitized.nested as Record<string, unknown>).passwordHash).toBe("[REDACTED]");
      expect((sanitized.nested as Record<string, unknown>).authToken).toBe("[REDACTED]");
      expect((sanitized.nested as Record<string, unknown>).safeField).toBe("ok");
    });
  });

  // OWASP A10: Server-Side Request Forgery (SSRF)
  describe("OWASP A10 — Server-Side Request Forgery (SSRF)", () => {
    it("bloquea direcciones privadas, loopback, metadata AWS/GCP, file:// y javascript:", () => {
      const maliciousUrls = [
        "http://127.0.0.1:8080/secret",
        "http://localhost/api/audit",
        "http://169.254.169.254/latest/meta-data/",
        "https://10.0.0.12/internal.png",
        "https://192.168.1.1/router.png",
        "https://[::1]/loopback.png",
        "file:///etc/passwd",
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "/images/../../etc/passwd",
        "https://untrusted-attacker.example/pic.jpg",
      ];

      for (const badUrl of maliciousUrls) {
        expect(() => validateSafeImageUrl(badUrl)).toThrowError(AppError);
      }
    });

    it("permite únicamente rutas seguras /images/* o dominios HTTPS en lista blanca", () => {
      expect(validateSafeImageUrl("/images/pandebono.webp")).toBe("/images/pandebono.webp");
      expect(validateSafeImageUrl("https://images.unsplash.com/photo-1509440159596")).toBe(
        "https://images.unsplash.com/photo-1509440159596"
      );
      expect(validateSafeImageUrl("")).toBeNull();
      expect(validateSafeImageUrl(null)).toBeNull();
    });
  });
});
