"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CakeSlice,
  Coffee,
  CreditCard,
  Croissant,
  Minus,
  Package,
  Plus,
  Search,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { ReceiptModal } from "@/components/ReceiptModal";
import { formatCOP, QUICK_BILLS_COP } from "@/domain/money";
import {
  CATEGORY_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  PRODUCT_CATEGORIES,
  type CashShiftDTO,
  type PaymentMethod,
  type ProductCategory,
  type ProductDTO,
  type SaleDTO,
  type SessionUser,
} from "@/domain/types";

interface CartItem {
  product: ProductDTO;
  quantity: number;
}

interface PosWorkspaceProps {
  user: SessionUser;
  initialProducts: ProductDTO[];
  initialShift: CashShiftDTO | null;
}

function CategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  category: ProductCategory;
  className?: string;
}) {
  switch (category) {
    case "PANADERIA":
      return <Croissant className={className} />;
    case "PASTELERIA":
      return <CakeSlice className={className} />;
    case "BEBIDAS":
      return <Coffee className={className} />;
    case "CIGARRERIA":
      return <Package className={className} />;
  }
}

const CATEGORY_BADGE_STYLES: Record<ProductCategory, string> = {
  PANADERIA: "bg-[#FFF1D6] text-[#8F5200] border-[#D9820B]",
  PASTELERIA: "bg-[#FCE8E6] text-[#921E1B] border-[#B92B27]",
  BEBIDAS: "bg-[#EFE4D6] text-[#24140D] border-[#5C4033]",
  CIGARRERIA: "bg-[#E6F4EC] text-[#144B34] border-[#1E6B4B]",
};

export function PosWorkspace({
  user,
  initialProducts,
  initialShift,
}: PosWorkspaceProps) {
  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);
  const [currentShift, setCurrentShift] = useState<CashShiftDTO | null>(initialShift);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | "TODOS">("TODOS");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("EFECTIVO");
  const [discountInput, setDiscountInput] = useState("0");
  const [receivedInput, setReceivedInput] = useState("");
  const [ageVerified, setAgeVerified] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedSale, setCompletedSale] = useState<SaleDTO | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [openingCashInput, setOpeningCashInput] = useState("150000");
  const [openingShift, setOpeningShift] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "TODOS" && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, search]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { TODOS: products.length };
    for (const c of PRODUCT_CATEGORIES) counts[c] = 0;
    for (const p of products) counts[p.category] = (counts[p.category] ?? 0) + 1;
    return counts;
  }, [products]);

  const cartQtyById = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of cart) map.set(item.product.id, item.quantity);
    return map;
  }, [cart]);

  const cartItemsCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart]
  );

  const subtotalCop = useMemo(
    () => cart.reduce((acc, item) => acc + item.product.priceCop * item.quantity, 0),
    [cart]
  );

  const discountCop = Math.max(0, Math.trunc(Number(discountInput) || 0));
  const totalCop = Math.max(0, subtotalCop - discountCop);
  const amountReceivedCop = Math.max(0, Math.trunc(Number(receivedInput) || 0));
  const changeCop =
    paymentMethod === "EFECTIVO" ? Math.max(0, amountReceivedCop - totalCop) : 0;

  const hasAgeRestricted = useMemo(
    () => cart.some((c) => c.product.requiresAgeCheck),
    [cart]
  );

  function addToCart(product: ProductDTO) {
    setErrorMsg(null);
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  function updateQuantity(productId: number, delta: number) {
    setErrorMsg(null);
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          if (next > item.product.stock) return item;
          return { ...item, quantity: next };
        })
        .filter((x): x is CartItem => x !== null)
    );
  }

  function removeFromCart(productId: number) {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }

  function clearCart() {
    setCart([]);
    setDiscountInput("0");
    setReceivedInput("");
    setAgeVerified(false);
    setNotes("");
    setErrorMsg(null);
  }

  async function refreshPosData() {
    const [prodRes, shiftRes] = await Promise.all([
      fetch("/api/products"),
      fetch("/api/cash-shifts"),
    ]);
    if (prodRes.ok) {
      const d = await prodRes.json();
      setProducts(d.products ?? []);
    }
    if (shiftRes.ok) {
      const d = await shiftRes.json();
      setCurrentShift(d.currentShift ?? null);
    }
  }

  async function handleQuickOpenShift() {
    setOpeningShift(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/cash-shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingCashCop: Math.max(0, Math.trunc(Number(openingCashInput) || 0)),
          notes: "Apertura rápida desde caja POS",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo abrir la caja.");
      } else {
        setCurrentShift(data.shift);
      }
    } catch {
      setErrorMsg("Error de conexión al abrir caja.");
    } finally {
      setOpeningShift(false);
    }
  }

  async function handleCheckout() {
    setErrorMsg(null);
    if (cart.length === 0) {
      setErrorMsg("Agrega al menos un producto a la comanda.");
      return;
    }
    if (!currentShift) {
      setErrorMsg("Debes abrir un turno de caja antes de registrar ventas.");
      return;
    }
    if (hasAgeRestricted && !ageVerified) {
      setErrorMsg(
        "Debes marcar la confirmación de mayoría de edad (+18) para vender cigarrillos."
      );
      return;
    }
    if (paymentMethod === "EFECTIVO" && amountReceivedCop < totalCop) {
      setErrorMsg(
        `El efectivo recibido (${formatCOP(amountReceivedCop)}) es menor al total (${formatCOP(totalCop)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
          })),
          paymentMethod,
          discountCop,
          amountReceivedCop: paymentMethod === "EFECTIVO" ? amountReceivedCop : totalCop,
          ageVerified: hasAgeRestricted ? ageVerified : false,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Error registrando la venta.");
        setSubmitting(false);
        return;
      }

      setCompletedSale(data.sale as SaleDTO);
      clearCart();
      setMobileCartOpen(false);
      await refreshPosData();
    } catch {
      setErrorMsg("Error de red al procesar el cobro.");
    } finally {
      setSubmitting(false);
    }
  }

  const renderCartContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b-2 border-[#24140D] bg-[#24140D] px-4 py-3 text-[#FFFBF2]">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-[#F4B43A]" />
          <h2 className="font-[family-name:var(--font-rotulo)] text-sm tracking-wide">
            COMANDA DE CAJA
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span
            data-testid="cart-count-badge"
            className="rounded-full bg-[#B92B27] px-2.5 py-0.5 font-[family-name:var(--font-mono)] text-xs font-bold"
          >
            {cartItemsCount} ítems
          </span>
          {mobileCartOpen && (
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              aria-label="Cerrar comanda"
              className="rounded border border-[#FFFBF2]/40 p-1 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Lista de productos en carrito */}
      <div className="flex-1 space-y-2 overflow-y-auto p-3.5 max-h-[38vh] lg:max-h-[36vh]">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#24140D]/30 bg-[#FAF3E6] py-8 text-center">
            <Coffee className="mb-2 h-8 w-8 text-[#5C4033]/60" />
            <p className="font-[family-name:var(--font-cartel)] text-sm font-bold text-[#24140D]">
              Comanda vacía
            </p>
            <p className="mt-0.5 text-xs text-[#5C4033]">
              Toca pan, pasteles, bebidas o cigarrería para sumar.
            </p>
          </div>
        ) : (
          cart.map(({ product, quantity }) => (
            <div
              key={product.id}
              data-testid={`cart-item-${product.sku}`}
              className="flex items-center justify-between gap-2 rounded-lg border-2 border-[#24140D] bg-white p-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-extrabold text-[#24140D]">
                    {product.name}
                  </p>
                  {product.requiresAgeCheck && (
                    <span className="shrink-0 rounded bg-[#B92B27] px-1 py-0.5 text-[9px] font-extrabold text-white">
                      +18
                    </span>
                  )}
                </div>
                <p className="font-[family-name:var(--font-mono)] text-[11px] text-[#5C4033]">
                  {formatCOP(product.priceCop)} × {quantity} ={" "}
                  <strong className="text-[#24140D]">
                    {formatCOP(product.priceCop * quantity)}
                  </strong>
                </p>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateQuantity(product.id, -1)}
                  aria-label={`Restar ${product.name}`}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border-2 border-[#24140D] bg-[#FAF3E6] hover:bg-[#FCE8E6]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center font-[family-name:var(--font-mono)] text-xs font-bold">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => updateQuantity(product.id, 1)}
                  disabled={quantity >= product.stock}
                  aria-label={`Sumar ${product.name}`}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border-2 border-[#24140D] bg-[#FAF3E6] hover:bg-[#E6F4EC] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeFromCart(product.id)}
                  aria-label={`Eliminar ${product.name}`}
                  className="ml-0.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded border-2 border-[#921E1B] bg-[#FCE8E6] text-[#921E1B]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Zona de cobro */}
      <div className="space-y-3 border-t-2 border-[#24140D] bg-[#FAF3E6] p-3.5">
        {/* Verificación +18 obligatoria para Cigarrería */}
        {hasAgeRestricted && (
          <label
            data-testid="age-check-box"
            className="flex cursor-pointer items-start gap-2 rounded-lg border-2 border-[#B92B27] bg-[#FCE8E6] p-2.5 text-xs font-bold text-[#921E1B]"
          >
            <input
              type="checkbox"
              data-testid="age-check-checkbox"
              checked={ageVerified}
              onChange={(e) => setAgeVerified(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#B92B27]"
            />
            <span>
              <ShieldAlert className="mr-1 inline h-4 w-4" />
              Confirmo que el cliente es mayor de 18 años (+18) para productos de cigarrería.
            </span>
          </label>
        )}

        {/* Método de pago colombiano */}
        <div>
          <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wider text-[#5C4033]">
            Medio de pago
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {PAYMENT_METHODS.map((method) => {
              const active = paymentMethod === method;
              return (
                <button
                  key={method}
                  type="button"
                  data-testid={`payment-${method}`}
                  onClick={() => {
                    setPaymentMethod(method);
                    if (method !== "EFECTIVO") setReceivedInput(String(totalCop));
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border-2 border-[#24140D] px-2 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-[#24140D] text-[#FFFBF2]"
                      : "bg-white text-[#24140D] hover:bg-[#FFF0D1]"
                  }`}
                >
                  {method === "EFECTIVO" && <Banknote className="h-3.5 w-3.5" />}
                  {(method === "NEQUI" || method === "DAVIPLATA") && (
                    <Smartphone className="h-3.5 w-3.5" />
                  )}
                  {method === "TARJETA" && <CreditCard className="h-3.5 w-3.5" />}
                  <span>{PAYMENT_METHOD_LABELS[method].split(" ")[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Descuento y Efectivo recibido */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="discount-cop"
              className="mb-1 block text-[11px] font-extrabold uppercase text-[#5C4033]"
            >
              Descuento COP
            </label>
            <input
              id="discount-cop"
              type="number"
              min={0}
              step={100}
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
              className="w-full rounded-lg border-2 border-[#24140D] bg-white px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-xs font-bold"
            />
          </div>

          {paymentMethod === "EFECTIVO" ? (
            <div>
              <label
                htmlFor="received-cop"
                className="mb-1 block text-[11px] font-extrabold uppercase text-[#5C4033]"
              >
                Efectivo Recibido
              </label>
              <input
                id="received-cop"
                data-testid="received-cop-input"
                type="number"
                min={0}
                step={500}
                placeholder={String(totalCop)}
                value={receivedInput}
                onChange={(e) => setReceivedInput(e.target.value)}
                className="w-full rounded-lg border-2 border-[#24140D] bg-white px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-xs font-bold"
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor="sale-notes"
                className="mb-1 block text-[11px] font-extrabold uppercase text-[#5C4033]"
              >
                Ref. / Nota
              </label>
              <input
                id="sale-notes"
                type="text"
                maxLength={120}
                placeholder="Ej: Comp. Nequi"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border-2 border-[#24140D] bg-white px-2.5 py-1.5 text-xs font-semibold"
              />
            </div>
          )}
        </div>

        {/* Billetes rápidos colombianos */}
        {paymentMethod === "EFECTIVO" && totalCop > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="bill-exacto"
              onClick={() => setReceivedInput(String(totalCop))}
              className="cursor-pointer rounded border-2 border-[#24140D] bg-[#FFF1D6] px-2 py-1 font-[family-name:var(--font-mono)] text-[11px] font-bold hover:bg-[#F4B43A]"
            >
              Exacto
            </button>
            {QUICK_BILLS_COP.slice(0, 5).map((bill) => (
              <button
                key={bill}
                type="button"
                data-testid={`bill-${bill}`}
                onClick={() => setReceivedInput(String(bill))}
                className="cursor-pointer rounded border-2 border-[#24140D] bg-white px-2 py-1 font-[family-name:var(--font-mono)] text-[11px] font-bold hover:bg-[#E6F4EC]"
              >
                {formatCOP(bill)}
              </button>
            ))}
          </div>
        )}

        {/* Resumen total y vueltas */}
        <div className="rounded-xl border-2 border-[#24140D] bg-white p-3 font-[family-name:var(--font-mono)]">
          <div className="flex justify-between text-xs text-[#5C4033]">
            <span>Subtotal</span>
            <span>{formatCOP(subtotalCop)}</span>
          </div>
          {discountCop > 0 && (
            <div className="flex justify-between text-xs text-[#B92B27]">
              <span>Descuento</span>
              <span>-{formatCOP(discountCop)}</span>
            </div>
          )}
          <div className="mt-1 flex items-baseline justify-between border-t border-dashed border-[#24140D] pt-1.5">
            <span className="font-[family-name:var(--font-sans)] text-xs font-extrabold uppercase">
              Total a cobrar
            </span>
            <span
              data-testid="cart-total-cop"
              className="text-xl font-bold text-[#B92B27]"
            >
              {formatCOP(totalCop)}
            </span>
          </div>
          {paymentMethod === "EFECTIVO" && amountReceivedCop >= totalCop && totalCop > 0 && (
            <div className="mt-1 flex justify-between text-xs font-bold text-[#1E6B4B]">
              <span>Vueltas / Cambio</span>
              <span data-testid="cart-change-cop">{formatCOP(changeCop)}</span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            data-testid="pos-error"
            className="rounded-lg border-2 border-[#921E1B] bg-[#FCE8E6] px-3 py-2 text-xs font-bold text-[#921E1B]"
          >
            {errorMsg}
          </div>
        )}

        <div className="flex gap-2">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="cartel-btn cursor-pointer rounded-xl bg-white px-3 py-3 text-xs font-extrabold text-[#24140D] hover:bg-[#FCE8E6]"
            >
              Limpiar
            </button>
          )}
          <button
            type="button"
            disabled={submitting || cart.length === 0 || !currentShift}
            onClick={handleCheckout}
            data-testid="checkout-submit-btn"
            className="cartel-btn flex-1 cursor-pointer rounded-xl bg-[#B92B27] py-3 font-[family-name:var(--font-rotulo)] text-sm tracking-wide text-[#FFFBF2] hover:bg-[#921E1B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "FACTURANDO..." : "COBRAR Y TIRILLA"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen pb-24 lg:pb-8">
      <Navbar user={user} currentShift={currentShift} />

      <main className="mx-auto max-w-7xl px-3 pt-4 sm:px-5">
        {/* Aviso si la caja está cerrada */}
        {!currentShift && (
          <div className="cartel-card mb-4 flex flex-col items-start justify-between gap-3 rounded-xl bg-[#FFF1D6] p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B92B27]" />
              <div>
                <p className="font-[family-name:var(--font-rotulo)] text-sm text-[#24140D]">
                  CAJA CERRADA — ABRE TURNO PARA VENDER
                </p>
                <p className="text-xs font-medium text-[#5C4033]">
                  Ingresa la base inicial en efectivo para iniciar la jornada del mostrador.
                </p>
              </div>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <input
                type="number"
                min={0}
                step={5000}
                value={openingCashInput}
                onChange={(e) => setOpeningCashInput(e.target.value)}
                aria-label="Base inicial en pesos"
                className="w-32 rounded-lg border-2 border-[#24140D] bg-white px-2.5 py-2 font-[family-name:var(--font-mono)] text-xs font-bold"
              />
              <button
                type="button"
                disabled={openingShift}
                onClick={handleQuickOpenShift}
                data-testid="quick-open-shift-btn"
                className="cartel-btn cursor-pointer rounded-lg bg-[#1E6B4B] px-3.5 py-2 text-xs font-extrabold text-white"
              >
                {openingShift ? "Abriendo..." : "Abrir Caja"}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Columna Izquierda: Catálogo táctil de barrio */}
          <section className="space-y-4 lg:col-span-8">
            {/* Buscador + Filtros por categoría */}
            <div className="cartel-card rounded-xl p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C4033]" />
                <input
                  type="search"
                  data-testid="product-search-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar pandebono, milhoja, tinto, cajetilla o SKU..."
                  className="w-full rounded-lg border-2 border-[#24140D] bg-white py-2.5 pl-9 pr-3 text-sm font-semibold text-[#24140D] placeholder:text-[#5C4033]/60 focus:outline-none focus:ring-2 focus:ring-[#D9820B]"
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="cat-TODOS"
                  onClick={() => setSelectedCategory("TODOS")}
                  className={`cartel-btn cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                    selectedCategory === "TODOS"
                      ? "bg-[#24140D] text-[#FFFBF2]"
                      : "bg-[#FFFBF2] text-[#24140D]"
                  }`}
                >
                  Todo el Mostrador ({categoryCounts.TODOS ?? 0})
                </button>
                {PRODUCT_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      data-testid={`cat-${cat}`}
                      onClick={() => setSelectedCategory(cat)}
                      className={`cartel-btn inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                        active
                          ? "bg-[#B92B27] text-[#FFFBF2]"
                          : "bg-[#FFFBF2] text-[#24140D] hover:bg-[#FAF3E6]"
                      }`}
                    >
                      <CategoryIcon category={cat} className="h-3.5 w-3.5" />
                      <span>{CATEGORY_META[cat].label}</span>
                      <span className="rounded bg-black/10 px-1.5 py-0.2 font-[family-name:var(--font-mono)] text-[10px]">
                        {categoryCounts[cat] ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cuadrícula de productos */}
            {filteredProducts.length === 0 ? (
              <div className="cartel-card rounded-xl p-8 text-center">
                <p className="font-[family-name:var(--font-rotulo)] text-base text-[#24140D]">
                  SIN RESULTADOS EN VITRINA
                </p>
                <p className="mt-1 text-xs text-[#5C4033]">
                  Prueba otra búsqueda o cambia de categoría.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((product) => {
                  const qtyInCart = cartQtyById.get(product.id) ?? 0;
                  const outOfStock = product.stock <= 0;
                  const lowStock = !outOfStock && product.stock <= product.minStock;

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={outOfStock}
                      data-testid={`product-card-${product.sku}`}
                      onClick={() => addToCart(product)}
                      className={`cartel-card-sm group relative flex cursor-pointer flex-col justify-between rounded-xl p-3 text-left transition-transform hover:-translate-y-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55 ${
                        qtyInCart > 0 ? "ring-2 ring-[#B92B27] ring-offset-1" : ""
                      }`}
                    >
                      {qtyInCart > 0 && (
                        <span className="absolute -right-2 -top-2 flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-[#24140D] bg-[#B92B27] px-1.5 font-[family-name:var(--font-mono)] text-xs font-extrabold text-[#FFFBF2] shadow-[2px_2px_0px_#24140D]">
                          {qtyInCart}
                        </span>
                      )}

                      <div>
                        <div className="mb-2 flex items-center justify-between gap-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${CATEGORY_BADGE_STYLES[product.category]}`}
                          >
                            <CategoryIcon category={product.category} className="h-3 w-3" />
                            {CATEGORY_META[product.category].shortLabel}
                          </span>
                          {product.requiresAgeCheck && (
                            <span className="rounded bg-[#B92B27] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                              +18
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-extrabold leading-snug text-[#24140D] group-hover:text-[#B92B27]">
                          {product.name}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#5C4033]">
                          {product.description}
                        </p>
                      </div>

                      <div className="mt-3 border-t border-dashed border-[#24140D]/30 pt-2">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="font-[family-name:var(--font-mono)] text-base font-bold text-[#24140D]">
                            {formatCOP(product.priceCop)}
                          </span>
                          <span className="text-[10px] font-semibold text-[#5C4033]">
                            /{product.unitLabel}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] font-bold">
                          <span className="font-[family-name:var(--font-mono)] text-[#5C4033]">
                            {product.sku}
                          </span>
                          <span
                            className={
                              outOfStock
                                ? "text-[#921E1B]"
                                : lowStock
                                ? "text-[#B45309]"
                                : "text-[#1E6B4B]"
                            }
                          >
                            {outOfStock ? "Agotado" : `Stock: ${product.stock}`}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Columna Derecha: Comanda fija en escritorio */}
          <aside className="hidden lg:col-span-4 lg:block">
            <div className="cartel-card sticky top-24 overflow-hidden rounded-xl">
              {renderCartContent}
            </div>
          </aside>
        </div>
      </main>

      {/* Barra fija inferior en móviles (< lg) */}
      <div
        data-testid="mobile-cart-bar"
        className="fixed bottom-0 left-0 right-0 z-30 border-t-2 border-[#24140D] bg-[#24140D] px-4 py-3 text-[#FFFBF2] lg:hidden"
      >
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold text-[#FFE9C7]">
              Comanda ({cartItemsCount} ítems)
            </p>
            <p className="font-[family-name:var(--font-mono)] text-lg font-bold">
              {formatCOP(totalCop)}
            </p>
          </div>
          <button
            type="button"
            data-testid="open-mobile-cart-btn"
            onClick={() => setMobileCartOpen(true)}
            className="cartel-btn cursor-pointer rounded-xl bg-[#B92B27] px-5 py-2.5 font-[family-name:var(--font-rotulo)] text-xs text-[#FFFBF2]"
          >
            VER COMANDA Y COBRAR
          </button>
        </div>
      </div>

      {/* Drawer móvil de comanda */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-40 flex items-end bg-[#24140D]/70 lg:hidden">
          <div className="cartel-card max-h-[90vh] w-full overflow-y-auto rounded-t-2xl">
            {renderCartContent}
          </div>
        </div>
      )}

      {/* Modal Tirilla POS */}
      {completedSale && (
        <ReceiptModal sale={completedSale} onClose={() => setCompletedSale(null)} />
      )}
    </div>
  );
}
