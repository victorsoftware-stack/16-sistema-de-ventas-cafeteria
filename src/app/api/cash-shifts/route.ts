import {
  getCurrentShift,
  listShifts,
  openCashShift,
} from "@/application/services/shift-service";
import { openShiftSchema, parseWithZod } from "@/application/validators";
import {
  guardMutationRequest,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/route-helper";
import { requirePermission } from "@/infrastructure/security/session";

export async function GET() {
  try {
    await requirePermission("cash:read");
    const [currentShift, history] = await Promise.all([
      getCurrentShift(),
      listShifts(15),
    ]);
    return jsonOk({ currentShift, history });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const actor = await requirePermission("cash:manage");
    const body = await parseJsonBody(request);
    const parsed = parseWithZod(openShiftSchema, body);

    const shift = await openCashShift(actor, parsed, ipAddress);
    return jsonOk({ shift }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
