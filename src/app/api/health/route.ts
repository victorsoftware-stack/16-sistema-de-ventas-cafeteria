import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { jsonError, jsonOk } from "@/infrastructure/http/route-helper";

export async function GET() {
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return jsonOk({
      status: "ok",
      service: "la-esquina-del-tinto-pos",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonError(err);
  }
}
