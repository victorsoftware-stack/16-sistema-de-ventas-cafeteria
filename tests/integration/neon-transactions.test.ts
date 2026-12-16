import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createProduct,
  deleteProduct,
  getProductById,
  listProducts,
} from "@/application/services/product-service";
import { createSale, voidSale } from "@/application/services/sale-service";
import { getCurrentShift, openCashShift } from "@/application/services/shift-service";
import { closeTxPool, getDb } from "@/db";
import { sales, users } from "@/db/schema";
import { AppError } from "@/domain/errors";
import type { SessionUser } from "@/domain/types";

function loadLocalEnvIfPresent() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadLocalEnvIfPresent();

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)("Integración Real con Neon Postgres (Transacciones ACID)", () => {
  let adminActor: SessionUser;
  let cajeroActor: SessionUser;
  const createdProductIds: number[] = [];
  const createdSaleIds: number[] = [];

  beforeAll(async () => {
    const db = getDb();
    const [adminRow] = await db.select().from(users).where(eq(users.username, "admin")).limit(1);
    const [cajeroRow] = await db.select().from(users).where(eq(users.username, "cajero")).limit(1);

    if (!adminRow || !cajeroRow) {
      throw new Error("Usuarios semilla admin/cajero no encontrados. Ejecuta npm run db:seed.");
    }

    adminActor = {
      id: adminRow.id,
      username: adminRow.username,
      fullName: adminRow.fullName,
      role: "ADMIN",
    };
    cajeroActor = {
      id: cajeroRow.id,
      username: cajeroRow.username,
      fullName: cajeroRow.fullName,
      role: "CAJERO",
    };

    const activeShift = await getCurrentShift();
    if (!activeShift) {
      await openCashShift(adminActor, { openingCashCop: 150000, notes: "Turno integración" }, "127.0.0.1");
    }
  });

  afterAll(async () => {
    const db = getDb();
    // Clean up test sales and products so production/dev catalog remains clean
    for (const saleId of createdSaleIds) {
      await db.delete(sales).where(eq(sales.id, saleId));
    }
    for (const productId of createdProductIds) {
      await deleteProduct(adminActor, productId, "127.0.0.1").catch(() => {});
    }
    await closeTxPool();
  });

  it("lista y filtra productos por las 4 categorías del negocio y búsqueda parametrizada", async () => {
    const all = await listProducts();
    expect(all.length).toBeGreaterThanOrEqual(20);

    const pan = await listProducts({ category: "PANADERIA" });
    expect(pan.length).toBeGreaterThan(0);
    expect(pan.every((p) => p.category === "PANADERIA")).toBe(true);

    const cig = await listProducts({ category: "CIGARRERIA" });
    expect(cig.some((p) => p.requiresAgeCheck)).toBe(true);

    const search = await listProducts({ search: "Pandebono" });
    expect(search.some((p) => p.name.toLowerCase().includes("pandebono"))).toBe(true);
  });

  it("ejecuta venta atómica descontando stock en Neon y lo restaura completamente al anularla", async () => {
    const uniqueSku = `TST-${Date.now().toString().slice(-6)}`;
    const product = await createProduct(
      adminActor,
      {
        sku: uniqueSku,
        name: "Pan Prueba Integración",
        description: "Producto temporal de prueba",
        category: "PANADERIA",
        priceCop: 3500,
        stock: 10,
        minStock: 2,
        unitLabel: "Unidad",
        requiresAgeCheck: false,
      },
      "127.0.0.1"
    );
    createdProductIds.push(product.id);

    // 1. Venta como CAJERO
    const sale = await createSale(
      cajeroActor,
      {
        items: [{ productId: product.id, quantity: 3 }],
        paymentMethod: "EFECTIVO",
        amountReceivedCop: 20000,
        ageVerified: false,
      },
      "127.0.0.1"
    );
    createdSaleIds.push(sale.id);

    expect(sale.totalCop).toBe(10500);
    expect(sale.changeCop).toBe(9500);
    expect(sale.receiptNumber).toMatch(/^ET-\d{8}-[A-F0-9]{6}$/);

    const afterSale = await getProductById(product.id);
    expect(afterSale.stock).toBe(7);

    // 2. Intento de sobreventa por líneas duplicadas (5 + 4 = 9 > 7 disponibles) -> debe fallar y NO descontar
    await expect(
      createSale(
        cajeroActor,
        {
          items: [
            { productId: product.id, quantity: 5 },
            { productId: product.id, quantity: 4 },
          ],
          paymentMethod: "NEQUI",
        },
        "127.0.0.1"
      )
    ).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK", statusCode: 409 });

    const stillSeven = await getProductById(product.id);
    expect(stillSeven.stock).toBe(7);

    // 3. Anulación como ADMIN -> restaura el stock exacto a 10
    const voided = await voidSale(
      adminActor,
      sale.id,
      "Prueba de integración de reversión de inventario",
      "127.0.0.1"
    );
    expect(voided.status).toBe("ANULADA");

    const afterVoid = await getProductById(product.id);
    expect(afterVoid.stock).toBe(10);
  });

  it("bloquea venta de cigarrillos (+18) si no se confirma mayoría de edad y la aprueba cuando se confirma", async () => {
    const uniqueSku = `CIGT-${Date.now().toString().slice(-5)}`;
    const cigProduct = await createProduct(
      adminActor,
      {
        sku: uniqueSku,
        name: "Cajetilla Prueba +18",
        description: "Control edad",
        category: "CIGARRERIA",
        priceCop: 8000,
        stock: 5,
        requiresAgeCheck: true,
      },
      "127.0.0.1"
    );
    createdProductIds.push(cigProduct.id);

    await expect(
      createSale(
        cajeroActor,
        {
          items: [{ productId: cigProduct.id, quantity: 1 }],
          paymentMethod: "EFECTIVO",
          amountReceivedCop: 10000,
          ageVerified: false,
        },
        "127.0.0.1"
      )
    ).rejects.toThrowError(AppError);

    const okSale = await createSale(
      cajeroActor,
      {
        items: [{ productId: cigProduct.id, quantity: 1 }],
        paymentMethod: "EFECTIVO",
        amountReceivedCop: 10000,
        ageVerified: true,
      },
      "127.0.0.1"
    );
    createdSaleIds.push(okSale.id);
    expect(okSale.ageVerified).toBe(true);
    expect(okSale.changeCop).toBe(2000);
  });
});
