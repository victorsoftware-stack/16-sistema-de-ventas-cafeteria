import { voidSale } from "@/application/services/sale-service";
import { parseWithZod, voidSaleSchema } from "@/application/validators";
import {
  guardMutationRequest,
  jsonError,
  jsonOk,
  parseJsonBody,
  parsePositiveIntId,
} from "@/infrastructure/http/route-helper";
import { requirePermission } from "@/infrastructure/security/session";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const actor = await requirePermission("pos:void_sale");
    const { id } = await context.params;
    const saleId = parsePositiveIntId(id);
    const body = await parseJsonBody(request);
    const parsed = parseWithZod(voidSaleSchema, body);

    const result = await voidSale(actor, saleId, parsed.reason, ipAddress);
    return jsonOk({ sale: result });
  } catch (err) {
    return jsonError(err);
  }
}
