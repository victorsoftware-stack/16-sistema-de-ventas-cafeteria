import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { listProducts } from "@/application/services/product-service";
import { getDashboardSummary, listRecentSales } from "@/application/services/sale-service";
import { getCurrentShift, listShifts } from "@/application/services/shift-service";
import { AdminDashboard } from "@/components/AdminDashboard";
import { getDb } from "@/db";
import { auditLogs } from "@/db/schema";
import { getServerSession } from "@/infrastructure/security/session";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const isAdmin = session.role === "ADMIN";
  const db = getDb();

  const [summary, products, sales, currentShift, shiftHistory, logs] =
    await Promise.all([
      getDashboardSummary(),
      listProducts({ includeInactive: isAdmin }),
      listRecentSales(30),
      getCurrentShift(),
      listShifts(15),
      isAdmin
        ? db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60)
        : Promise.resolve([]),
    ]);

  return (
    <AdminDashboard
      user={session}
      initialSummary={summary}
      initialProducts={products}
      initialSales={sales}
      initialShift={currentShift}
      initialShiftHistory={shiftHistory}
      initialAuditLogs={logs.map((l) => ({
        id: l.id,
        actorId: l.actorId,
        actorUsername: l.actorUsername,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId,
        ipAddress: l.ipAddress,
        metadataJson: l.metadataJson,
        createdAt: l.createdAt.toISOString(),
      }))}
    />
  );
}
