import { NextResponse } from "next/server";
import { AppError, toPublicErrorResponse } from "@/domain/errors";
import { recordAuditLog } from "@/infrastructure/security/audit";
import { assertSameOrigin } from "@/infrastructure/security/csrf";
import { extractClientIp } from "@/infrastructure/security/rate-limit";

export async function parseJsonBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Se requiere Content-Type: application/json.",
      415
    );
  }
  try {
    return await request.json();
  } catch {
    throw new AppError("VALIDATION_ERROR", "El cuerpo JSON está mal formado.", 400);
  }
}

export async function guardMutationRequest(request: Request): Promise<string> {
  const ip = extractClientIp(request);
  try {
    assertSameOrigin(request);
  } catch (err) {
    if (err instanceof AppError && err.code === "CSRF_REJECTED") {
      await recordAuditLog({
        actorUsername: "anonymous",
        action: "SECURITY_CSRF_BLOCKED",
        entityType: "HTTP",
        ipAddress: ip,
        metadata: {
          method: request.method,
          origin: request.headers.get("origin"),
        },
      });
    }
    throw err;
  }
  return ip;
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

export function jsonError(err: unknown): NextResponse {
  const { status, body } = toPublicErrorResponse(err);
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export function parsePositiveIntId(rawId: string): number {
  if (!/^\d+$/.test(rawId)) {
    throw new AppError("VALIDATION_ERROR", "Identificador numérico inválido.", 400);
  }
  const parsed = Number(rawId);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new AppError("VALIDATION_ERROR", "Identificador fuera de rango.", 400);
  }
  return parsed;
}
