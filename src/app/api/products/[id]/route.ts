import {
  deleteProduct,
  getProductById,
  updateProduct,
} from "@/application/services/product-service";
import { parseWithZod, updateProductSchema } from "@/application/validators";
import {
  guardMutationRequest,
  jsonError,
  jsonOk,
  parseJsonBody,
  parsePositiveIntId,
} from "@/infrastructure/http/route-helper";
import { requirePermission } from "@/infrastructure/security/session";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const productId = parsePositiveIntId(id);
    const product = await getProductById(productId);
    return jsonOk({ product });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const actor = await requirePermission("inventory:write");
    const { id } = await context.params;
    const productId = parsePositiveIntId(id);
    const body = await parseJsonBody(request);
    const parsed = parseWithZod(updateProductSchema, body);

    const product = await updateProduct(actor, productId, parsed, ipAddress);
    return jsonOk({ product });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const actor = await requirePermission("inventory:write");
    const { id } = await context.params;
    const productId = parsePositiveIntId(id);

    const result = await deleteProduct(actor, productId, ipAddress);
    return jsonOk(result);
  } catch (err) {
    return jsonError(err);
  }
}
