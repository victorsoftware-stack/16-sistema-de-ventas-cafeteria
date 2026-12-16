import { closeCashShift } from "@/application/services/shift-service";
import { closeShiftSchema, parseWithZod } from "@/application/validators";
import {
  guardMutationRequest,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/route-helper";
import { requirePermission } from "@/infrastructure/security/session";

export async function POST(request: Request) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const actor = await requirePermission("cash:manage");
    const body = await parseJsonBody(request);
    const parsed = parseWithZod(closeShiftSchema, body);

    const shift = await closeCashShift(actor, parsed, ipAddress);
    return jsonOk({ shift });
  } catch (err) {
    return jsonError(err);
  }
}
