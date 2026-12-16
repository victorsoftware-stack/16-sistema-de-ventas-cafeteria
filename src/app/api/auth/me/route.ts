import { jsonError, jsonOk } from "@/infrastructure/http/route-helper";
import { getServerSession } from "@/infrastructure/security/session";

export async function GET() {
  try {
    const user = await getServerSession();
    return jsonOk({ user });
  } catch (err) {
    return jsonError(err);
  }
}
