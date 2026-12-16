import { randomBytes } from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, getTxDb } from "@/db";
import { cashShifts, products, saleItems, sales, users } from "@/db/schema";
import { AppError } from "@/domain/errors";
import { calculateSaleTotals } from "@/domain/money";
import {
  assertAgeVerificationIfNeeded,
  assertPermission,
  assertStockAvailable,
  sanitizePlainText,
} from "@/domain/rules";
import type {
  PaymentMethod,
  ProductCategory,
  SaleDTO,
  SaleStatus,
  SessionUser,
} from "@/domain/types";
import { recordAuditLog } from "@/infrastructure/security/audit";

function generateReceiptNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `ET-${y}${m}${d}-${suffix}`;
}

export async function createSale(
  actor: SessionUser,
  input: {
    items: Array<{ productId: number; quantity: number }>;
    paymentMethod: PaymentMethod;
    discountCop?: number;
    amountReceivedCop?: number;
    ageVerified?: boolean;
    notes?: string;
  },
  ipAddress: string
): Promise<SaleDTO> {
  assertPermission(actor.role, "pos:sell");

  // Merge duplicate productIds in cart to prevent stock split bypass (OWASP A04)
  const mergedQuantities = new Map<number, number>();
  for (const item of input.items) {
    mergedQuantities.set(
      item.productId,
      (mergedQuantities.get(item.productId) ?? 0) + item.quantity
    );
  }
  const uniqueProductIds = Array.from(mergedQuantities.keys());
  const cleanNotes = input.notes ? sanitizePlainText(input.notes, 200) : null;

  const txDb = getTxDb();

  const createdSale = await txDb.transaction(async (tx) => {
    const activeShifts = await tx
      .select()
      .from(cashShifts)
      .where(eq(cashShifts.status, "ABIERTA"))
      .orderBy(desc(cashShifts.openedAt))
      .limit(1);

    const activeShift = activeShifts[0];
    if (!activeShift) {
      throw new AppError(
        "SHIFT_REQUIRED",
        "No hay turno de caja abierto. Abre la caja con base inicial antes de facturar.",
        409
      );
    }

    const dbProducts = await tx
      .select()
      .from(products)
      .where(and(inArray(products.id, uniqueProductIds), eq(products.isActive, true)));

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    for (const productId of uniqueProductIds) {
      if (!productMap.has(productId)) {
        throw new AppError(
          "NOT_FOUND",
          `El producto #${productId} no existe o está inactivo.`,
          404
        );
      }
    }

    // OWASP A04: Cigarrería age verification (+18)
    const itemsMeta = uniqueProductIds.map((id) => {
      const p = productMap.get(id)!;
      return { name: p.name, requiresAgeCheck: p.requiresAgeCheck };
    });
    assertAgeVerificationIfNeeded(itemsMeta, Boolean(input.ageVerified));

    // OWASP A01/A08: Authoritative prices ALWAYS read from PostgreSQL, never client payload
    const pricedInputs = uniqueProductIds.map((id) => {
      const p = productMap.get(id)!;
      const quantity = mergedQuantities.get(id)!;
      assertStockAvailable(quantity, p.stock, p.name);
      return {
        productId: p.id,
        productName: p.name,
        unitPriceCop: p.priceCop,
        quantity,
      };
    });

    const totals = calculateSaleTotals({
      items: pricedInputs,
      discountCop: input.discountCop ?? 0,
      paymentMethod: input.paymentMethod,
      amountReceivedCop: input.amountReceivedCop,
    });

    // Atomic stock deduction per line (guarded by WHERE stock >= quantity)
    for (const line of totals.lines) {
      const updated = await tx
        .update(products)
        .set({
          stock: sql`${products.stock} - ${line.quantity}`,
          updatedAt: new Date(),
        })
        .where(and(eq(products.id, line.productId), gte(products.stock, line.quantity)))
        .returning({ id: products.id, stock: products.stock });

      if (updated.length === 0) {
        throw new AppError(
          "INSUFFICIENT_STOCK",
          `Stock insuficiente para "${line.productName}" durante la transacción.`,
          409
        );
      }
    }

    const receiptNumber = generateReceiptNumber();
    const [saleRow] = await tx
      .insert(sales)
      .values({
        receiptNumber,
        shiftId: activeShift.id,
        cashierId: actor.id,
        paymentMethod: input.paymentMethod,
        subtotalCop: totals.subtotalCop,
        discountCop: totals.discountCop,
        totalCop: totals.totalCop,
        amountReceivedCop: totals.amountReceivedCop,
        changeCop: totals.changeCop,
        status: "COMPLETADA",
        ageVerified: Boolean(input.ageVerified),
        notes: cleanNotes,
      })
      .returning();

    const insertedItems = await tx
      .insert(saleItems)
      .values(
        totals.lines.map((line) => {
          const p = productMap.get(line.productId)!;
          return {
            saleId: saleRow.id,
            productId: p.id,
            productNameSnapshot: p.name,
            categorySnapshot: p.category,
            quantity: line.quantity,
            unitPriceCop: line.unitPriceCop,
            subtotalCop: line.subtotalCop,
          };
        })
      )
      .returning();

    return {
      id: saleRow.id,
      receiptNumber: saleRow.receiptNumber,
      shiftId: saleRow.shiftId,
      cashierId: saleRow.cashierId,
      cashierName: actor.fullName,
      paymentMethod: saleRow.paymentMethod as PaymentMethod,
      subtotalCop: saleRow.subtotalCop,
      discountCop: saleRow.discountCop,
      totalCop: saleRow.totalCop,
      amountReceivedCop: saleRow.amountReceivedCop,
      changeCop: saleRow.changeCop,
      status: saleRow.status as SaleStatus,
      ageVerified: saleRow.ageVerified,
      notes: saleRow.notes,
      voidReason: saleRow.voidReason,
      createdAt: saleRow.createdAt.toISOString(),
      items: insertedItems.map((it) => ({
        id: it.id,
        productId: it.productId,
        productName: it.productNameSnapshot,
        category: it.categorySnapshot as ProductCategory,
        quantity: it.quantity,
        unitPriceCop: it.unitPriceCop,
        subtotalCop: it.subtotalCop,
      })),
    } satisfies SaleDTO;
  });

  await recordAuditLog({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "SALE_CREATED",
    entityType: "SALE",
    entityId: createdSale.id,
    ipAddress,
    metadata: {
      receiptNumber: createdSale.receiptNumber,
      totalCop: createdSale.totalCop,
      paymentMethod: createdSale.paymentMethod,
      itemCount: createdSale.items.reduce((acc, i) => acc + i.quantity, 0),
      ageVerified: createdSale.ageVerified,
    },
  });

  return createdSale;
}

export async function voidSale(
  actor: SessionUser,
  saleId: number,
  reason: string,
  ipAddress: string
): Promise<{ id: number; receiptNumber: string; status: "ANULADA"; voidReason: string }> {
  assertPermission(actor.role, "pos:void_sale");

  const cleanReason = sanitizePlainText(reason, 200);
  if (cleanReason.length < 5) {
    throw new AppError("VALIDATION_ERROR", "El motivo de anulación es obligatorio.", 400);
  }

  const txDb = getTxDb();

  const voided = await txDb.transaction(async (tx) => {
    const found = await tx
      .select()
      .from(sales)
      .where(eq(sales.id, saleId))
      .limit(1);

    const sale = found[0];
    if (!sale) {
      throw new AppError("NOT_FOUND", "Venta no encontrada.", 404);
    }
    if (sale.status === "ANULADA") {
      throw new AppError("CONFLICT", "Esta venta ya fue anulada previamente.", 409);
    }

    const items = await tx
      .select()
      .from(saleItems)
      .where(eq(saleItems.saleId, saleId));

    // Restore product stock atomically
    for (const item of items) {
      await tx
        .update(products)
        .set({
          stock: sql`${products.stock} + ${item.quantity}`,
          updatedAt: new Date(),
        })
        .where(eq(products.id, item.productId));
    }

    const [updatedSale] = await tx
      .update(sales)
      .set({
        status: "ANULADA",
        voidReason: cleanReason,
        voidedById: actor.id,
        voidedAt: new Date(),
      })
      .where(eq(sales.id, saleId))
      .returning();

    return {
      id: updatedSale.id,
      receiptNumber: updatedSale.receiptNumber,
      status: "ANULADA" as const,
      voidReason: cleanReason,
    };
  });

  await recordAuditLog({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "SALE_VOIDED",
    entityType: "SALE",
    entityId: voided.id,
    ipAddress,
    metadata: {
      receiptNumber: voided.receiptNumber,
      reason: voided.voidReason,
    },
  });

  return voided;
}

export async function listRecentSales(limit = 30): Promise<SaleDTO[]> {
  const db = getDb();
  const safeLimit = Math.min(Math.max(1, limit), 100);

  const saleRows = await db
    .select({
      sale: sales,
      cashierName: users.fullName,
    })
    .from(sales)
    .innerJoin(users, eq(sales.cashierId, users.id))
    .orderBy(desc(sales.createdAt))
    .limit(safeLimit);

  if (saleRows.length === 0) return [];

  const saleIds = saleRows.map((r) => r.sale.id);
  const allItems = await db
    .select()
    .from(saleItems)
    .where(inArray(saleItems.saleId, saleIds));

  const itemsBySaleId = new Map<number, typeof allItems>();
  for (const it of allItems) {
    const arr = itemsBySaleId.get(it.saleId) ?? [];
    arr.push(it);
    itemsBySaleId.set(it.saleId, arr);
  }

  return saleRows.map(({ sale, cashierName }) => ({
    id: sale.id,
    receiptNumber: sale.receiptNumber,
    shiftId: sale.shiftId,
    cashierId: sale.cashierId,
    cashierName,
    paymentMethod: sale.paymentMethod as PaymentMethod,
    subtotalCop: sale.subtotalCop,
    discountCop: sale.discountCop,
    totalCop: sale.totalCop,
    amountReceivedCop: sale.amountReceivedCop,
    changeCop: sale.changeCop,
    status: sale.status as SaleStatus,
    ageVerified: sale.ageVerified,
    notes: sale.notes,
    voidReason: sale.voidReason,
    createdAt: sale.createdAt.toISOString(),
    items: (itemsBySaleId.get(sale.id) ?? []).map((it) => ({
      id: it.id,
      productId: it.productId,
      productName: it.productNameSnapshot,
      category: it.categorySnapshot as ProductCategory,
      quantity: it.quantity,
      unitPriceCop: it.unitPriceCop,
      subtotalCop: it.subtotalCop,
    })),
  }));
}

export async function getDashboardSummary() {
  const db = getDb();

  const [completedSales, allProducts] = await Promise.all([
    db
      .select({
        id: sales.id,
        totalCop: sales.totalCop,
        paymentMethod: sales.paymentMethod,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .where(eq(sales.status, "COMPLETADA"))
      .orderBy(desc(sales.createdAt))
      .limit(500),
    db.select().from(products).where(eq(products.isActive, true)),
  ]);

  const completedIds = completedSales.map((s) => s.id);
  const completedItems =
    completedIds.length > 0
      ? await db
          .select()
          .from(saleItems)
          .where(inArray(saleItems.saleId, completedIds))
      : [];

  const totalRevenueCop = completedSales.reduce((acc, s) => acc + s.totalCop, 0);
  const byPaymentMethod: Record<PaymentMethod, number> = {
    EFECTIVO: 0,
    NEQUI: 0,
    DAVIPLATA: 0,
    TARJETA: 0,
  };

  for (const s of completedSales) {
    const pm = s.paymentMethod as PaymentMethod;
    if (pm in byPaymentMethod) {
      byPaymentMethod[pm] += s.totalCop;
    }
  }

  const byCategory: Record<ProductCategory, { units: number; revenueCop: number }> = {
    PANADERIA: { units: 0, revenueCop: 0 },
    PASTELERIA: { units: 0, revenueCop: 0 },
    BEBIDAS: { units: 0, revenueCop: 0 },
    CIGARRERIA: { units: 0, revenueCop: 0 },
  };

  for (const it of completedItems) {
    const cat = it.categorySnapshot as ProductCategory;
    if (cat in byCategory) {
      byCategory[cat].units += it.quantity;
      byCategory[cat].revenueCop += it.subtotalCop;
    }
  }

  const lowStockProducts = allProducts
    .filter((p) => p.stock <= p.minStock)
    .map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category as ProductCategory,
      stock: p.stock,
      minStock: p.minStock,
    }));

  return {
    totalSalesCount: completedSales.length,
    totalRevenueCop,
    averageTicketCop:
      completedSales.length > 0 ? Math.round(totalRevenueCop / completedSales.length) : 0,
    byPaymentMethod,
    byCategory,
    lowStockCount: lowStockProducts.length,
    lowStockProducts,
    activeProductsCount: allProducts.length,
  };
}
