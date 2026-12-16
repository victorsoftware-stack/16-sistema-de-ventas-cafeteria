import { getDashboardSummary } from "@/application/services/sale-service";
import { jsonError, jsonOk } from "@/infrastructure/http/route-helper";
import { requirePermission } from "@/infrastructure/security/session";

export async function GET() {
  try {
    await requirePermission("reports:read");
    const summary = await getDashboardSummary();
    return jsonOk({ summary });
  } catch (err) {
    return jsonError(err);
  }
}
