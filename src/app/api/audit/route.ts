import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLogs } from "@/db/schema";
import { jsonError, jsonOk } from "@/infrastructure/http/route-helper";
import { requirePermission } from "@/infrastructure/security/session";

export async function GET(request: Request) {
  try {
    await requirePermission("audit:read");
    const url = new URL(request.url);
    const limitParam = Number(url.searchParams.get("limit") ?? "60");
    const limit = Math.min(Math.max(1, Number.isFinite(limitParam) ? limitParam : 60), 200);

    const db = getDb();
    const logs = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);

    return jsonOk({
      logs: logs.map((l) => ({
        id: l.id,
        actorId: l.actorId,
        actorUsername: l.actorUsername,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId,
        ipAddress: l.ipAddress,
        metadataJson: l.metadataJson,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return jsonError(err);
  }
}
