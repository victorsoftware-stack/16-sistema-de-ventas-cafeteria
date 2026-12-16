import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cashShifts, sales, users } from "@/db/schema";
import { AppError } from "@/domain/errors";
import { calculateCashShiftReconciliation } from "@/domain/money";
import { assertPermission, sanitizePlainText } from "@/domain/rules";
import type { CashShiftDTO, SessionUser, ShiftStatus } from "@/domain/types";
import { recordAuditLog } from "@/infrastructure/security/audit";

async function enrichShift(shift: typeof cashShifts.$inferSelect): Promise<CashShiftDTO> {
  const db = getDb();
  const [openedByRow, closedByRow, shiftSales] = await Promise.all([
    db
      .select({ fullName: users.fullName })
      .from(users)
      .where(eq(users.id, shift.openedById))
      .limit(1),
    shift.closedById
      ? db
          .select({ fullName: users.fullName })
          .from(users)
          .where(eq(users.id, shift.closedById))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({
        paymentMethod: sales.paymentMethod,
        totalCop: sales.totalCop,
      })
      .from(sales)
      .where(and(eq(sales.shiftId, shift.id), eq(sales.status, "COMPLETADA"))),
  ]);

  let cashSalesCop = 0;
  let digitalSalesCop = 0;
  for (const s of shiftSales) {
    if (s.paymentMethod === "EFECTIVO") {
      cashSalesCop += s.totalCop;
    } else {
      digitalSalesCop += s.totalCop;
    }
  }

  const totalSalesCop = cashSalesCop + digitalSalesCop;
  const expectedCashCop = shift.expectedCashCop ?? shift.openingCashCop + cashSalesCop;

  return {
    id: shift.id,
    openedById: shift.openedById,
    openedByName: openedByRow[0]?.fullName ?? "Usuario",
    closedByName: closedByRow[0]?.fullName ?? null,
    status: shift.status as ShiftStatus,
    openingCashCop: shift.openingCashCop,
    expectedCashCop,
    countedCashCop: shift.countedCashCop,
    differenceCop: shift.differenceCop,
    totalSalesCop,
    cashSalesCop,
    digitalSalesCop,
    salesCount: shiftSales.length,
    notes: shift.notes,
    openedAt: shift.openedAt.toISOString(),
    closedAt: shift.closedAt ? shift.closedAt.toISOString() : null,
  };
}

export async function getCurrentShift(): Promise<CashShiftDTO | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(cashShifts)
    .where(eq(cashShifts.status, "ABIERTA"))
    .orderBy(desc(cashShifts.openedAt))
    .limit(1);

  if (!rows[0]) return null;
  return enrichShift(rows[0]);
}

export async function listShifts(limit = 15): Promise<CashShiftDTO[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(cashShifts)
    .orderBy(desc(cashShifts.openedAt))
    .limit(Math.min(Math.max(1, limit), 50));

  return Promise.all(rows.map(enrichShift));
}

export async function openCashShift(
  actor: SessionUser,
  input: { openingCashCop: number; notes?: string },
  ipAddress: string
): Promise<CashShiftDTO> {
  assertPermission(actor.role, "cash:manage");

  const db = getDb();
  const existing = await db
    .select({ id: cashShifts.id })
    .from(cashShifts)
    .where(eq(cashShifts.status, "ABIERTA"))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError(
      "SHIFT_ALREADY_OPEN",
      "Ya existe un turno de caja abierto. Ciérralo antes de abrir uno nuevo.",
      409
    );
  }

  const cleanNotes = input.notes ? sanitizePlainText(input.notes, 200) : null;
  const [created] = await db
    .insert(cashShifts)
    .values({
      openedById: actor.id,
      status: "ABIERTA",
      openingCashCop: input.openingCashCop,
      notes: cleanNotes,
    })
    .returning();

  await recordAuditLog({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "SHIFT_OPENED",
    entityType: "CASH_SHIFT",
    entityId: created.id,
    ipAddress,
    metadata: { openingCashCop: created.openingCashCop },
  });

  return enrichShift(created);
}

export async function closeCashShift(
  actor: SessionUser,
  input: { countedCashCop: number; notes?: string },
  ipAddress: string
): Promise<CashShiftDTO> {
  assertPermission(actor.role, "cash:manage");

  const db = getDb();
  const openRows = await db
    .select()
    .from(cashShifts)
    .where(eq(cashShifts.status, "ABIERTA"))
    .orderBy(desc(cashShifts.openedAt))
    .limit(1);

  const openShift = openRows[0];
  if (!openShift) {
    throw new AppError("SHIFT_REQUIRED", "No hay un turno de caja abierto para cerrar.", 409);
  }

  const enriched = await enrichShift(openShift);
  const { expectedCashCop, differenceCop } = calculateCashShiftReconciliation({
    openingCashCop: openShift.openingCashCop,
    cashSalesCop: enriched.cashSalesCop,
    countedCashCop: input.countedCashCop,
  });

  const cleanNotes = input.notes
    ? sanitizePlainText(input.notes, 200)
    : openShift.notes;

  const [closed] = await db
    .update(cashShifts)
    .set({
      status: "CERRADA",
      closedById: actor.id,
      expectedCashCop,
      countedCashCop: input.countedCashCop,
      differenceCop,
      notes: cleanNotes,
      closedAt: new Date(),
    })
    .where(eq(cashShifts.id, openShift.id))
    .returning();

  await recordAuditLog({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "SHIFT_CLOSED",
    entityType: "CASH_SHIFT",
    entityId: closed.id,
    ipAddress,
    metadata: {
      openingCashCop: closed.openingCashCop,
      expectedCashCop,
      countedCashCop: input.countedCashCop,
      differenceCop,
    },
  });

  return enrichShift(closed);
}
