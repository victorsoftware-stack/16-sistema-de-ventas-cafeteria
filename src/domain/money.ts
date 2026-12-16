import { AppError } from "./errors";
import type { PaymentMethod } from "./types";

export const QUICK_BILLS_COP = [2000, 5000, 10000, 20000, 50000, 100000] as const;

export const MAX_LINE_QUANTITY = 500;
export const MAX_DISCOUNT_PERCENT = 50;

/**
 * Deterministically formats Colombian Pesos without fractional digits, e.g. 2500 -> "$ 2.500"
 */
export function formatCOP(amount: number): string {
  const safe = Math.trunc(Number.isFinite(amount) ? amount : 0);
  const sign = safe < 0 ? "-" : "";
  const absStr = Math.abs(safe).toString();
  const grouped = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}$ ${grouped}`;
}

export interface PricedLineInput {
  productId: number;
  productName: string;
  unitPriceCop: number;
  quantity: number;
}

export interface ComputedSaleTotals {
  subtotalCop: number;
  discountCop: number;
  totalCop: number;
  amountReceivedCop: number;
  changeCop: number;
  lines: Array<PricedLineInput & { subtotalCop: number }>;
}

export function calculateSaleTotals(params: {
  items: PricedLineInput[];
  discountCop?: number;
  paymentMethod: PaymentMethod;
  amountReceivedCop?: number;
}): ComputedSaleTotals {
  const { items, paymentMethod } = params;
  const discountCop = Math.trunc(params.discountCop ?? 0);

  if (!items || items.length === 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Debe incluir al menos un producto en la venta.",
      400
    );
  }

  let subtotalCop = 0;
  const lines = items.map((item) => {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new AppError(
        "VALIDATION_ERROR",
        `La cantidad para "${item.productName}" debe ser un entero positivo.`,
        400
      );
    }
    if (item.quantity > MAX_LINE_QUANTITY) {
      throw new AppError(
        "VALIDATION_ERROR",
        `La cantidad máxima por línea es ${MAX_LINE_QUANTITY} unidades.`,
        400
      );
    }
    if (!Number.isInteger(item.unitPriceCop) || item.unitPriceCop < 0) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Precio inválido para "${item.productName}".`,
        400
      );
    }

    const lineSubtotal = item.unitPriceCop * item.quantity;
    subtotalCop += lineSubtotal;
    return {
      ...item,
      subtotalCop: lineSubtotal,
    };
  });

  if (discountCop < 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "El descuento no puede ser negativo.",
      400
    );
  }

  const maxAllowedDiscount = Math.floor((subtotalCop * MAX_DISCOUNT_PERCENT) / 100);
  if (discountCop > maxAllowedDiscount) {
    throw new AppError(
      "VALIDATION_ERROR",
      `El descuento máximo permitido es el ${MAX_DISCOUNT_PERCENT}% (${formatCOP(maxAllowedDiscount)}).`,
      400
    );
  }

  const totalCop = subtotalCop - discountCop;

  if (paymentMethod === "EFECTIVO") {
    const received = Math.trunc(params.amountReceivedCop ?? 0);
    if (received < totalCop) {
      throw new AppError(
        "INSUFFICIENT_PAYMENT",
        `El monto recibido (${formatCOP(received)}) es menor al total (${formatCOP(totalCop)}).`,
        400
      );
    }
    return {
      subtotalCop,
      discountCop,
      totalCop,
      amountReceivedCop: received,
      changeCop: received - totalCop,
      lines,
    };
  }

  // Digital payments (Nequi, Daviplata, Tarjeta) settle the exact total
  return {
    subtotalCop,
    discountCop,
    totalCop,
    amountReceivedCop: totalCop,
    changeCop: 0,
    lines,
  };
}

export function calculateCashShiftReconciliation(params: {
  openingCashCop: number;
  cashSalesCop: number;
  countedCashCop: number;
}): { expectedCashCop: number; differenceCop: number } {
  if (!Number.isInteger(params.openingCashCop) || params.openingCashCop < 0) {
    throw new AppError("VALIDATION_ERROR", "La base de caja inicial no puede ser negativa.", 400);
  }
  if (!Number.isInteger(params.countedCashCop) || params.countedCashCop < 0) {
    throw new AppError("VALIDATION_ERROR", "El efectivo contado no puede ser negativo.", 400);
  }

  const expectedCashCop = params.openingCashCop + params.cashSalesCop;
  const differenceCop = params.countedCashCop - expectedCashCop;
  return { expectedCashCop, differenceCop };
}
