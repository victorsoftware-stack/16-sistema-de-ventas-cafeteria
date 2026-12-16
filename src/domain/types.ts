export const PRODUCT_CATEGORIES = [
  "PANADERIA",
  "PASTELERIA",
  "BEBIDAS",
  "CIGARRERIA",
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const PAYMENT_METHODS = [
  "EFECTIVO",
  "NEQUI",
  "DAVIPLATA",
  "TARJETA",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const USER_ROLES = ["ADMIN", "CAJERO"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SALE_STATUSES = ["COMPLETADA", "ANULADA"] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

export const SHIFT_STATUSES = ["ABIERTA", "CERRADA"] as const;
export type ShiftStatus = (typeof SHIFT_STATUSES)[number];

export const CATEGORY_META: Record<
  ProductCategory,
  { label: string; shortLabel: string; tagline: string; accent: string }
> = {
  PANADERIA: {
    label: "Panadería",
    shortLabel: "Pan",
    tagline: "Recién salido del horno",
    accent: "amber",
  },
  PASTELERIA: {
    label: "Pastelería",
    shortLabel: "Pasteles",
    tagline: "Tortas, hojaldres y empanadas",
    accent: "crimson",
  },
  BEBIDAS: {
    label: "Bebidas",
    shortLabel: "Bebidas",
    tagline: "Tinto, perico, aromáticas y frías",
    accent: "espresso",
  },
  CIGARRERIA: {
    label: "Cigarrería",
    shortLabel: "Cigarrería",
    tagline: "Cajetillas (+18), mecato y dulces",
    accent: "emerald",
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  EFECTIVO: "Efectivo",
  NEQUI: "Nequi",
  DAVIPLATA: "Daviplata",
  TARJETA: "Tarjeta / Datáfono",
};

export interface SessionUser {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
}

export interface ProductDTO {
  id: number;
  sku: string;
  name: string;
  description: string;
  category: ProductCategory;
  priceCop: number;
  stock: number;
  minStock: number;
  unitLabel: string;
  requiresAgeCheck: boolean;
  isActive: boolean;
  imageUrl: string | null;
}

export interface SaleItemDTO {
  id: number;
  productId: number;
  productName: string;
  category: ProductCategory;
  quantity: number;
  unitPriceCop: number;
  subtotalCop: number;
}

export interface SaleDTO {
  id: number;
  receiptNumber: string;
  shiftId: number | null;
  cashierId: number;
  cashierName: string;
  paymentMethod: PaymentMethod;
  subtotalCop: number;
  discountCop: number;
  totalCop: number;
  amountReceivedCop: number;
  changeCop: number;
  status: SaleStatus;
  ageVerified: boolean;
  notes: string | null;
  voidReason: string | null;
  createdAt: string;
  items: SaleItemDTO[];
}

export interface CashShiftDTO {
  id: number;
  openedById: number;
  openedByName: string;
  closedByName: string | null;
  status: ShiftStatus;
  openingCashCop: number;
  expectedCashCop: number;
  countedCashCop: number | null;
  differenceCop: number | null;
  totalSalesCop: number;
  cashSalesCop: number;
  digitalSalesCop: number;
  salesCount: number;
  notes: string | null;
  openedAt: string;
  closedAt: string | null;
}
