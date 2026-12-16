import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    username: text("username").notNull().unique(),
    fullName: text("full_name").notNull(),
    role: text("role").notNull(),
    passwordHash: text("password_hash").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("users_role_check", sql`${table.role} IN ('ADMIN', 'CAJERO')`),
  ]
);

export const products = pgTable(
  "products",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    sku: text("sku").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    category: text("category").notNull(),
    priceCop: integer("price_cop").notNull(),
    stock: integer("stock").notNull().default(0),
    minStock: integer("min_stock").notNull().default(5),
    unitLabel: text("unit_label").notNull().default("Unidad"),
    requiresAgeCheck: boolean("requires_age_check").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    imageUrl: text("image_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "products_category_check",
      sql`${table.category} IN ('PANADERIA', 'PASTELERIA', 'BEBIDAS', 'CIGARRERIA')`
    ),
    check("products_price_non_negative", sql`${table.priceCop} >= 0`),
    check("products_stock_non_negative", sql`${table.stock} >= 0`),
    check("products_min_stock_non_negative", sql`${table.minStock} >= 0`),
    index("products_category_active_idx").on(table.category, table.isActive),
    index("products_name_idx").on(table.name),
  ]
);

export const cashShifts = pgTable(
  "cash_shifts",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    openedById: bigint("opened_by_id", { mode: "number" })
      .notNull()
      .references(() => users.id),
    closedById: bigint("closed_by_id", { mode: "number" }).references(() => users.id),
    status: text("status").notNull().default("ABIERTA"),
    openingCashCop: bigint("opening_cash_cop", { mode: "number" }).notNull(),
    expectedCashCop: bigint("expected_cash_cop", { mode: "number" }),
    countedCashCop: bigint("counted_cash_cop", { mode: "number" }),
    differenceCop: bigint("difference_cop", { mode: "number" }),
    notes: text("notes"),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    check("cash_shifts_status_check", sql`${table.status} IN ('ABIERTA', 'CERRADA')`),
    check("cash_shifts_opening_non_negative", sql`${table.openingCashCop} >= 0`),
    index("cash_shifts_opened_by_idx").on(table.openedById),
    index("cash_shifts_closed_by_idx").on(table.closedById),
    index("cash_shifts_status_idx").on(table.status),
  ]
);

export const sales = pgTable(
  "sales",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    receiptNumber: text("receipt_number").notNull().unique(),
    shiftId: bigint("shift_id", { mode: "number" }).references(() => cashShifts.id),
    cashierId: bigint("cashier_id", { mode: "number" })
      .notNull()
      .references(() => users.id),
    paymentMethod: text("payment_method").notNull(),
    subtotalCop: bigint("subtotal_cop", { mode: "number" }).notNull(),
    discountCop: bigint("discount_cop", { mode: "number" }).notNull().default(0),
    totalCop: bigint("total_cop", { mode: "number" }).notNull(),
    amountReceivedCop: bigint("amount_received_cop", { mode: "number" }).notNull(),
    changeCop: bigint("change_cop", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("COMPLETADA"),
    ageVerified: boolean("age_verified").notNull().default(false),
    notes: text("notes"),
    voidReason: text("void_reason"),
    voidedById: bigint("voided_by_id", { mode: "number" }).references(() => users.id),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "sales_payment_method_check",
      sql`${table.paymentMethod} IN ('EFECTIVO', 'NEQUI', 'DAVIPLATA', 'TARJETA')`
    ),
    check("sales_status_check", sql`${table.status} IN ('COMPLETADA', 'ANULADA')`),
    check("sales_totals_non_negative", sql`${table.subtotalCop} >= 0 AND ${table.discountCop} >= 0 AND ${table.totalCop} >= 0 AND ${table.changeCop} >= 0`),
    index("sales_shift_id_idx").on(table.shiftId),
    index("sales_cashier_id_idx").on(table.cashierId),
    index("sales_voided_by_idx").on(table.voidedById),
    index("sales_created_at_idx").on(table.createdAt),
  ]
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    saleId: bigint("sale_id", { mode: "number" })
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    productId: bigint("product_id", { mode: "number" })
      .notNull()
      .references(() => products.id),
    productNameSnapshot: text("product_name_snapshot").notNull(),
    categorySnapshot: text("category_snapshot").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceCop: integer("unit_price_cop").notNull(),
    subtotalCop: bigint("subtotal_cop", { mode: "number" }).notNull(),
  },
  (table) => [
    check("sale_items_quantity_positive", sql`${table.quantity} > 0`),
    check("sale_items_price_non_negative", sql`${table.unitPriceCop} >= 0 AND ${table.subtotalCop} >= 0`),
    index("sale_items_sale_id_idx").on(table.saleId),
    index("sale_items_product_id_idx").on(table.productId),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    actorId: bigint("actor_id", { mode: "number" }).references(() => users.id),
    actorUsername: text("actor_username").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    ipAddress: text("ip_address"),
    metadataJson: text("metadata_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_logs_actor_id_idx").on(table.actorId),
    index("audit_logs_action_idx").on(table.action),
    index("audit_logs_created_at_idx").on(table.createdAt),
  ]
);
