import {
  createProduct,
  listProducts,
} from "@/application/services/product-service";
import { createProductSchema, parseWithZod } from "@/application/validators";
import {
  guardMutationRequest,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/route-helper";
import { getServerSession, requirePermission } from "@/infrastructure/security/session";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const category = url.searchParams.get("category");
    const search = url.searchParams.get("search");
    const wantInactive = url.searchParams.get("includeInactive") === "true";

    // Only authenticated ADMIN can view deactivated products
    let includeInactive = false;
    if (wantInactive) {
      const session = await getServerSession();
      if (session?.role === "ADMIN") {
        includeInactive = true;
      }
    }

    const items = await listProducts({ category, search, includeInactive });
    return jsonOk({ products: items });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const actor = await requirePermission("inventory:write");
    const body = await parseJsonBody(request);
    const parsed = parseWithZod(createProductSchema, body);

    const product = await createProduct(actor, parsed, ipAddress);
    return jsonOk({ product }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
