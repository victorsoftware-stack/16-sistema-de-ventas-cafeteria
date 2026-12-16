import { describe, expect, it } from "vitest";
import {
  createProductSchema,
  createSaleSchema,
  parseWithZod,
  voidSaleSchema,
} from "@/application/validators";
import { AppError } from "@/domain/errors";
import {
  calculateCashShiftReconciliation,
  calculateSaleTotals,
  formatCOP,
} from "@/domain/money";
import { assertAgeVerificationIfNeeded } from "@/domain/rules";

describe("Integración de Dominio POS — La Esquina del Tinto", () => {
  it("formatea pesos colombianos (COP) de forma determinística sin decimales", () => {
    expect(formatCOP(0)).toBe("$ 0");
    expect(formatCOP(2800)).toBe("$ 2.800");
    expect(formatCOP(150000)).toBe("$ 150.000");
    expect(formatCOP(1250000)).toBe("$ 1.250.000");
    expect(formatCOP(-4500)).toBe("-$ 4.500");
  });

  it("calcula correctamente una comanda mixta (Panadería + Pastelería + Bebidas) en efectivo con vueltas", () => {
    const result = calculateSaleTotals({
      items: [
        { productId: 1, productName: "Pandebono Valluno", unitPriceCop: 2800, quantity: 2 },
        { productId: 2, productName: "Pastel de Pollo", unitPriceCop: 5200, quantity: 1 },
        { productId: 3, productName: "Tinto Campesino", unitPriceCop: 2000, quantity: 2 },
      ],
      discountCop: 800,
      paymentMethod: "EFECTIVO",
      amountReceivedCop: 20000,
    });

    // 5600 + 5200 + 4000 = 14800 - 800 = 14000; cambio = 20000 - 14000 = 6000
    expect(result.subtotalCop).toBe(14800);
    expect(result.discountCop).toBe(800);
    expect(result.totalCop).toBe(14000);
    expect(result.amountReceivedCop).toBe(20000);
    expect(result.changeCop).toBe(6000);
  });

  it("liquida pagos digitales (Nequi / Daviplata / Tarjeta) por el total exacto sin vueltas", () => {
    const result = calculateSaleTotals({
      items: [
        { productId: 4, productName: "Torta Tres Leches", unitPriceCop: 7200, quantity: 2 },
      ],
      paymentMethod: "NEQUI",
    });

    expect(result.totalCop).toBe(14400);
    expect(result.amountReceivedCop).toBe(14400);
    expect(result.changeCop).toBe(0);
  });

  it("rechaza pago en efectivo insuficiente, cantidades inválidas y descuentos excesivos", () => {
    expect(() =>
      calculateSaleTotals({
        items: [{ productId: 1, productName: "Tinto", unitPriceCop: 2000, quantity: 2 }],
        paymentMethod: "EFECTIVO",
        amountReceivedCop: 3000,
      })
    ).toThrowError(AppError);

    expect(() =>
      calculateSaleTotals({
        items: [{ productId: 1, productName: "Tinto", unitPriceCop: 2000, quantity: 0 }],
        paymentMethod: "EFECTIVO",
        amountReceivedCop: 2000,
      })
    ).toThrowError(AppError);

    expect(() =>
      calculateSaleTotals({
        items: [{ productId: 1, productName: "Milhoja", unitPriceCop: 6500, quantity: 1 }],
        discountCop: 4000, // > 50%
        paymentMethod: "EFECTIVO",
        amountReceivedCop: 10000,
      })
    ).toThrowError(AppError);
  });

  it("exige verificación de mayoría de edad (+18) para productos restringidos de cigarrería", () => {
    expect(() =>
      assertAgeVerificationIfNeeded(
        [
          { name: "Tinto Campesino", requiresAgeCheck: false },
          { name: "Cajetilla Clásica x10", requiresAgeCheck: true },
        ],
        false
      )
    ).toThrowError(/mayoría de edad/i);

    expect(() =>
      assertAgeVerificationIfNeeded(
        [{ name: "Cajetilla Clásica x10", requiresAgeCheck: true }],
        true
      )
    ).not.toThrow();
  });

  it("calcula el arqueo de caja exacto, con sobrante y con faltante", () => {
    expect(
      calculateCashShiftReconciliation({
        openingCashCop: 150000,
        cashSalesCop: 85500,
        countedCashCop: 235500,
      })
    ).toEqual({ expectedCashCop: 235500, differenceCop: 0 });

    expect(
      calculateCashShiftReconciliation({
        openingCashCop: 150000,
        cashSalesCop: 50000,
        countedCashCop: 202000,
      })
    ).toEqual({ expectedCashCop: 200000, differenceCop: 2000 });

    expect(
      calculateCashShiftReconciliation({
        openingCashCop: 150000,
        cashSalesCop: 50000,
        countedCashCop: 195000,
      })
    ).toEqual({ expectedCashCop: 200000, differenceCop: -5000 });
  });

  it("valida estrictamente payloads de venta, producto y anulación con Zod", () => {
    const validSale = parseWithZod(createSaleSchema, {
      items: [{ productId: 1, quantity: 3 }],
      paymentMethod: "DAVIPLATA",
      ageVerified: false,
    });
    expect(validSale.discountCop).toBe(0);

    const validProduct = parseWithZod(createProductSchema, {
      sku: "pan-901",
      name: "Pan Blandito",
      category: "PANADERIA",
      priceCop: 1200,
      stock: 30,
    });
    expect(validProduct.sku).toBe("PAN-901");

    expect(() => parseWithZod(voidSaleSchema, { reason: "abc" })).toThrowError(AppError);
  });
});
