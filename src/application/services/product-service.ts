import { and, asc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { products, saleItems } from "@/db/schema";
import { AppError } from "@/domain/errors";
import {
  assertPermission,
  sanitizePlainText,
  validateSafeImageUrl,
} from "@/domain/rules";
import {
  PRODUCT_CATEGORIES,
  type ProductCategory,
  type ProductDTO,
  type SessionUser,
} from "@/domain/types";
import { recordAuditLog } from "@/infrastructure/security/audit";

function mapProductRow(row: typeof products.$inferSelect): ProductDTO {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    category: row.category as ProductCategory,
    priceCop: row.priceCop,
    stock: row.stock,
    minStock: row.minStock,
    unitLabel: row.unitLabel,
    requiresAgeCheck: row.requiresAgeCheck,
    isActive: row.isActive,
    imageUrl: row.imageUrl,
  };
}

export async function listProducts(params?: {
  category?: string | null;
  search?: string | null;
  includeInactive?: boolean;
}): Promise<ProductDTO[]> {
  const db = getDb();
  const conditions = [];

  if (!params?.includeInactive) {
    conditions.push(eq(products.isActive, true));
  }

  if (
    params?.category &&
    (PRODUCT_CATEGORIES as readonly string[]).includes(params.category.toUpperCase())
  ) {
    conditions.push(eq(products.category, params.category.toUpperCase()));
  }

  if (params?.search && params.search.trim().length > 0) {
    const cleanTerm = params.search.trim().slice(0, 80);
    // Parameterized ILIKE via Drizzle ORM — immune to SQL injection (OWASP A03)
    const pattern = `%${cleanTerm}%`;
    conditions.push(
      or(
        ilike(products.name, pattern),
        ilike(products.sku, pattern),
        ilike(products.description, pattern)
      )
    );
  }

  const rows = await db
    .select()
    .from(products)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(products.category), asc(products.name));

  return rows.map(mapProductRow);
}

export async function getProductById(productId: number): Promise<ProductDTO> {
  const db = getDb();
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);

  if (!rows[0]) {
    throw new AppError("NOT_FOUND", "Producto no encontrado.", 404);
  }
  return mapProductRow(rows[0]);
}

export async function createProduct(
  actor: SessionUser,
  input: {
    sku: string;
    name: string;
    description?: string;
    category: ProductCategory;
    priceCop: number;
    stock: number;
    minStock?: number;
    unitLabel?: string;
    requiresAgeCheck?: boolean;
    imageUrl?: string | null;
  },
  ipAddress: string
): Promise<ProductDTO> {
  assertPermission(actor.role, "inventory:write");

  const safeImageUrl = validateSafeImageUrl(input.imageUrl);
  const safeName = sanitizePlainText(input.name, 100);
  const safeDescription = sanitizePlainText(input.description ?? "", 250);
  const safeUnitLabel = sanitizePlainText(input.unitLabel ?? "Unidad", 30) || "Unidad";

  const db = getDb();
  const existingSku = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.sku, input.sku))
    .limit(1);

  if (existingSku.length > 0) {
    throw new AppError("CONFLICT", `Ya existe un producto con el SKU ${input.sku}.`, 409);
  }

  const [created] = await db
    .insert(products)
    .values({
      sku: input.sku,
      name: safeName,
      description: safeDescription,
      category: input.category,
      priceCop: input.priceCop,
      stock: input.stock,
      minStock: input.minStock ?? 5,
      unitLabel: safeUnitLabel,
      requiresAgeCheck: input.requiresAgeCheck ?? false,
      imageUrl: safeImageUrl,
      isActive: true,
    })
    .returning();

  await recordAuditLog({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "PRODUCT_CREATED",
    entityType: "PRODUCT",
    entityId: created.id,
    ipAddress,
    metadata: {
      sku: created.sku,
      name: created.name,
      category: created.category,
      priceCop: created.priceCop,
      stock: created.stock,
    },
  });

  return mapProductRow(created);
}

export async function updateProduct(
  actor: SessionUser,
  productId: number,
  input: {
    name?: string;
    description?: string;
    category?: ProductCategory;
    priceCop?: number;
    stock?: number;
    minStock?: number;
    unitLabel?: string;
    requiresAgeCheck?: boolean;
    isActive?: boolean;
    imageUrl?: string | null;
  },
  ipAddress: string
): Promise<ProductDTO> {
  assertPermission(actor.role, "inventory:write");

  const db = getDb();
  const currentRows = await db
    .select()
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);

  const current = currentRows[0];
  if (!current) {
    throw new AppError("NOT_FOUND", "Producto no encontrado.", 404);
  }

  const safeImageUrl =
    input.imageUrl !== undefined ? validateSafeImageUrl(input.imageUrl) : current.imageUrl;

  const [updated] = await db
    .update(products)
    .set({
      name: input.name !== undefined ? sanitizePlainText(input.name, 100) : current.name,
      description:
        input.description !== undefined
          ? sanitizePlainText(input.description, 250)
          : current.description,
      category: input.category ?? current.category,
      priceCop: input.priceCop ?? current.priceCop,
      stock: input.stock ?? current.stock,
      minStock: input.minStock ?? current.minStock,
      unitLabel:
        input.unitLabel !== undefined
          ? sanitizePlainText(input.unitLabel, 30) || current.unitLabel
          : current.unitLabel,
      requiresAgeCheck: input.requiresAgeCheck ?? current.requiresAgeCheck,
      isActive: input.isActive ?? current.isActive,
      imageUrl: safeImageUrl,
      updatedAt: new Date(),
    })
    .where(eq(products.id, productId))
    .returning();

  await recordAuditLog({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "PRODUCT_UPDATED",
    entityType: "PRODUCT",
    entityId: updated.id,
    ipAddress,
    metadata: {
      sku: updated.sku,
      previousPriceCop: current.priceCop,
      newPriceCop: updated.priceCop,
      previousStock: current.stock,
      newStock: updated.stock,
      isActive: updated.isActive,
    },
  });

  return mapProductRow(updated);
}

export async function deleteProduct(
  actor: SessionUser,
  productId: number,
  ipAddress: string
): Promise<{ mode: "deleted" | "deactivated"; productId: number }> {
  assertPermission(actor.role, "inventory:write");

  const db = getDb();
  const currentRows = await db
    .select()
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);

  const current = currentRows[0];
  if (!current) {
    throw new AppError("NOT_FOUND", "Producto no encontrado.", 404);
  }

  const referenced = await db
    .select({ id: saleItems.id })
    .from(saleItems)
    .where(eq(saleItems.productId, productId))
    .limit(1);

  if (referenced.length > 0) {
    await db
      .update(products)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(products.id, productId));

    await recordAuditLog({
      actorId: actor.id,
      actorUsername: actor.username,
      action: "PRODUCT_DEACTIVATED",
      entityType: "PRODUCT",
      entityId: productId,
      ipAddress,
      metadata: { sku: current.sku, reason: "REFERENCED_IN_SALES" },
    });

    return { mode: "deactivated", productId };
  }

  await db.delete(products).where(eq(products.id, productId));

  await recordAuditLog({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "PRODUCT_DELETED",
    entityType: "PRODUCT",
    entityId: productId,
    ipAddress,
    metadata: { sku: current.sku, name: current.name },
  });

  return { mode: "deleted", productId };
}
