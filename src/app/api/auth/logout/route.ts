import {
  guardMutationRequest,
  jsonError,
  jsonOk,
} from "@/infrastructure/http/route-helper";
import { recordAuditLog } from "@/infrastructure/security/audit";
import { clearSessionCookie, getServerSession } from "@/infrastructure/security/session";

export async function POST(request: Request) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const session = await getServerSession();
    await clearSessionCookie();

    if (session) {
      await recordAuditLog({
        actorId: session.id,
        actorUsername: session.username,
        action: "AUTH_LOGOUT",
        entityType: "AUTH",
        entityId: session.id,
        ipAddress,
      });
    }

    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
