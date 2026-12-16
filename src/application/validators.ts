import { z } from "zod";
import { AppError } from "@/domain/errors";
import { MAX_LINE_QUANTITY } from "@/domain/money";
import { PAYMENT_METHODS, PRODUCT_CATEGORIES } from "@/domain/types";

export const loginSchema = z
  .object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "El usuario debe tener al menos 3 caracteres.")
      .max(40, "El usuario es demasiado largo.")
      .regex(/^[a-z0-9._-]+$/, "El usuario solo puede contener letras, números, puntos, guiones y guion bajo."),
    password: z
      .string()
      .min(1, "Debes ingresar tu contraseña.")
      .max(128, "Contraseña demasiado larga."),
  })
  .strict();

export const createProductSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, "El SKU debe tener al menos 3 caracteres.")
      .max(24, "El SKU máximo es de 24 caracteres.")
      .regex(/^[A-Z0-9-]+$/, "El SKU solo admite letras mayúsculas, números y guiones."),
    name: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(100, "El nombre máximo es de 100 caracteres."),
    description: z.string().trim().max(250, "La descripción máxima es de 250 caracteres.").optional().default(""),
    category: z.enum(PRODUCT_CATEGORIES, {
      message: "Categoría inválida. Debe ser PANADERIA, PASTELERIA, BEBIDAS o CIGARRERIA.",
    }),
    priceCop: z
      .number()
      .int("El precio debe ser un entero en pesos colombianos (COP).")
      .min(100, "El precio mínimo es $ 100 COP.")
      .max(50_000_000, "El precio supera el límite permitido."),
    stock: z
      .number()
      .int("El stock debe ser un número entero.")
      .min(0, "El stock no puede ser negativo.")
      .max(100_000, "El stock supera el límite permitido."),
    minStock: z
      .number()
      .int("El stock mínimo debe ser un entero.")
      .min(0, "El stock mínimo no puede ser negativo.")
      .max(10_000, "El stock mínimo supera el límite permitido.")
      .optional()
      .default(5),
    unitLabel: z
      .string()
      .trim()
      .min(1, "Indica la unidad de medida.")
      .max(30, "La unidad es demasiado larga.")
      .optional()
      .default("Unidad"),
    requiresAgeCheck: z.boolean().optional().default(false),
    imageUrl: z.string().trim().max(400).nullable().optional(),
  })
  .strict();

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(250).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    priceCop: z.number().int().min(100).max(50_000_000).optional(),
    stock: z.number().int().min(0).max(100_000).optional(),
    minStock: z.number().int().min(0).max(10_000).optional(),
    unitLabel: z.string().trim().min(1).max(30).optional(),
    requiresAgeCheck: z.boolean().optional(),
    isActive: z.boolean().optional(),
    imageUrl: z.string().trim().max(400).nullable().optional(),
  })
  .strict();

export const createSaleSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            productId: z.number().int().positive("ID de producto inválido."),
            quantity: z
              .number()
              .int("La cantidad debe ser un número entero.")
              .min(1, "La cantidad mínima es 1.")
              .max(MAX_LINE_QUANTITY, `La cantidad máxima por producto es ${MAX_LINE_QUANTITY}.`),
          })
          .strict()
      )
      .min(1, "Agrega al menos un producto al carrito.")
      .max(50, "Máximo 50 líneas por tirilla."),
    paymentMethod: z.enum(PAYMENT_METHODS, {
      message: "Método de pago inválido.",
    }),
    discountCop: z
      .number()
      .int("El descuento debe ser un entero en COP.")
      .min(0, "El descuento no puede ser negativo.")
      .max(10_000_000)
      .optional()
      .default(0),
    amountReceivedCop: z
      .number()
      .int("El valor recibido debe ser un entero en COP.")
      .min(0, "El valor recibido no puede ser negativo.")
      .max(100_000_000)
      .optional(),
    ageVerified: z.boolean().optional().default(false),
    notes: z.string().trim().max(200, "Las notas no pueden superar 200 caracteres.").optional(),
  })
  .strict();

export const voidSaleSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Debes indicar un motivo de anulación (mínimo 5 caracteres).")
      .max(200, "El motivo es demasiado largo."),
  })
  .strict();

export const openShiftSchema = z
  .object({
    openingCashCop: z
      .number()
      .int("La base de caja debe ser un entero en COP.")
      .min(0, "La base de caja no puede ser negativa.")
      .max(50_000_000),
    notes: z.string().trim().max(200).optional(),
  })
  .strict();

export const closeShiftSchema = z
  .object({
    countedCashCop: z
      .number()
      .int("El efectivo contado debe ser un entero en COP.")
      .min(0, "El efectivo contado no puede ser negativo.")
      .max(200_000_000),
    notes: z.string().trim().max(200).optional(),
  })
  .strict();

export function parseWithZod<T extends z.ZodTypeAny>(
  schema: T,
  payload: unknown
): z.infer<T> {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
      fieldErrors[key] = fieldErrors[key] ?? [];
      fieldErrors[key].push(issue.message);
    }
    const firstMsg = result.error.issues[0]?.message ?? "Datos de entrada inválidos.";
    throw new AppError("VALIDATION_ERROR", firstMsg, 400, fieldErrors);
  }
  return result.data;
}
