import { createSale, listRecentSales } from "@/application/services/sale-service";
import { createSaleSchema, parseWithZod } from "@/application/validators";
import {
  guardMutationRequest,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/route-helper";
import { requirePermission } from "@/infrastructure/security/session";

export async function GET(request: Request) {
  try {
    await requirePermission("reports:read");
    const url = new URL(request.url);
    const limitParam = Number(url.searchParams.get("limit") ?? "30");
    const limit = Number.isFinite(limitParam) ? limitParam : 30;

    const sales = await listRecentSales(limit);
    return jsonOk({ sales });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const actor = await requirePermission("pos:sell");
    const body = await parseJsonBody(request);
    const parsed = parseWithZod(createSaleSchema, body);

    const sale = await createSale(actor, parsed, ipAddress);
    return jsonOk({ sale }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
