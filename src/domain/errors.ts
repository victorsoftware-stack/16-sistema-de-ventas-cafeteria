export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INSUFFICIENT_STOCK"
  | "AGE_VERIFICATION_REQUIRED"
  | "INSUFFICIENT_PAYMENT"
  | "SHIFT_REQUIRED"
  | "SHIFT_ALREADY_OPEN"
  | "RATE_LIMITED"
  | "CSRF_REJECTED"
  | "SSRF_REJECTED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, string[]>;

  constructor(
    code: ErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, string[]>
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function toPublicErrorResponse(err: unknown): {
  status: number;
  body: { error: string; code: ErrorCode; details?: Record<string, string[]> };
} {
  if (err instanceof AppError) {
    return {
      status: err.statusCode,
      body: {
        error: err.message,
        code: err.code,
        ...(err.details ? { details: err.details } : {}),
      },
    };
  }
  // OWASP A05: Never expose internal stack traces, SQL queries, or system paths
  return {
    status: 500,
    body: {
      error: "Ocurrió un error interno procesando la solicitud.",
      code: "INTERNAL_ERROR",
    },
  };
}
