import { authenticateUser } from "@/application/services/auth-service";
import { loginSchema, parseWithZod } from "@/application/validators";
import {
  guardMutationRequest,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/route-helper";
import { setSessionCookie } from "@/infrastructure/security/session";

export async function POST(request: Request) {
  try {
    const ipAddress = await guardMutationRequest(request);
    const body = await parseJsonBody(request);
    const parsed = parseWithZod(loginSchema, body);

    const user = await authenticateUser({
      username: parsed.username,
      password: parsed.password,
      ipAddress,
    });

    await setSessionCookie(user);
    return jsonOk({ user }, 200);
  } catch (err) {
    return jsonError(err);
  }
}
