import { getDb } from "@/db";
import { auditLogs } from "@/db/schema";

const SENSITIVE_KEY_PATTERN =
  /(password|pass|secret|token|cookie|authorization|jwt|hash|credential)/i;

/**
 * OWASP A09: Recursively strips secrets/credentials before storing structured audit metadata.
 */
export function redactSensitiveMetadata(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveMetadata(item));
  }
  if (typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        clean[k] = "[REDACTED]";
      } else {
        clean[k] = redactSensitiveMetadata(v);
      }
    }
    return clean;
  }
  return value;
}

export interface AuditInput {
  actorId?: number | null;
  actorUsername: string;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    const db = getDb();
    const safeMetadata = input.metadata
      ? JSON.stringify(redactSensitiveMetadata(input.metadata))
      : null;

    await db.insert(auditLogs).values({
      actorId: input.actorId ?? null,
      actorUsername: input.actorUsername.slice(0, 60),
      action: input.action.slice(0, 60),
      entityType: input.entityType.slice(0, 40),
      entityId: input.entityId !== undefined && input.entityId !== null ? String(input.entityId) : null,
      ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
      metadataJson: safeMetadata,
    });
  } catch (err) {
    // Never crash business operations if audit persistence fails, emit sanitized warning
    console.error("[AUDIT_WARN] Failed to record audit log:", input.action, err instanceof Error ? err.message : "unknown");
  }
}
