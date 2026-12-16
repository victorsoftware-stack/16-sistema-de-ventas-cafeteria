"use client";

import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  Lock,
  PackagePlus,
  Pencil,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { formatCOP } from "@/domain/money";
import {
  CATEGORY_META,
  PAYMENT_METHOD_LABELS,
  PRODUCT_CATEGORIES,
  type CashShiftDTO,
  type PaymentMethod,
  type ProductCategory,
  type ProductDTO,
  type SaleDTO,
  type SessionUser,
} from "@/domain/types";

interface DashboardSummary {
  totalSalesCount: number;
  totalRevenueCop: number;
  averageTicketCop: number;
  byPaymentMethod: Record<PaymentMethod, number>;
  byCategory: Record<ProductCategory, { units: number; revenueCop: number }>;
  lowStockCount: number;
  lowStockProducts: Array<{
    id: number;
    sku: string;
    name: string;
    category: ProductCategory;
    stock: number;
    minStock: number;
  }>;
  activeProductsCount: number;
}

interface AuditLogItem {
  id: number;
  actorId: number | null;
  actorUsername: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  metadataJson: string | null;
  createdAt: string;
}

interface AdminDashboardProps {
  user: SessionUser;
  initialSummary: DashboardSummary;
  initialProducts: ProductDTO[];
  initialSales: SaleDTO[];
  initialShift: CashShiftDTO | null;
  initialShiftHistory: CashShiftDTO[];
  initialAuditLogs: AuditLogItem[];
}

type AdminTab = "resumen" | "inventario" | "caja" | "auditoria";

const OWASP_CONTROLS = [
  { id: "A01", name: "Broken Access Control", status: "RBAC ADMIN/CAJERO + precios en servidor" },
  { id: "A02", name: "Cryptographic Failures", status: "scrypt con sal + JWT HS256 HttpOnly/SameSite" },
  { id: "A03", name: "Injection", status: "Drizzle ORM parametrizado + Zod estricto" },
  { id: "A04", name: "Insecure Design", status: "Stock atómico SQL + verificación +18 + motivos de anulación" },
  { id: "A05", name: "Security Misconfiguration", status: "CSP, X-Frame-Options, nosniff, sin X-Powered-By" },
  { id: "A06", name: "Vulnerable Components", status: "npm audit automatizado en CI GitHub Actions" },
  { id: "A07", name: "Auth Failures", status: "Rate limiting login (429) + mensajes uniformes" },
  { id: "A08", name: "Data Integrity Failures", status: "Validación Origin CSRF + bloqueo mass-assignment" },
  { id: "A09", name: "Logging & Monitoring", status: "Tabla audit_logs con redacción automática de secretos" },
  { id: "A10", name: "SSRF", status: "Lista blanca estricta de URLs de imagen y bloqueo IP privada" },
];

export function AdminDashboard({
  user,
  initialSummary,
  initialProducts,
  initialSales,
  initialShift,
  initialShiftHistory,
  initialAuditLogs,
}: AdminDashboardProps) {
  const isAdmin = user.role === "ADMIN";
  const [tab, setTab] = useState<AdminTab>("resumen");
  const [summary, setSummary] = useState(initialSummary);
  const [products, setProducts] = useState(initialProducts);
  const [sales, setSales] = useState(initialSales);
  const [currentShift, setCurrentShift] = useState(initialShift);
  const [shiftHistory, setShiftHistory] = useState(initialShiftHistory);
  const [auditLogs, setAuditLogs] = useState(initialAuditLogs);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Form estado nuevo / editar producto
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ProductCategory>("PANADERIA");
  const [priceCop, setPriceCop] = useState("2500");
  const [stock, setStock] = useState("20");
  const [minStock, setMinStock] = useState("5");
  const [unitLabel, setUnitLabel] = useState("Unidad");
  const [requiresAgeCheck, setRequiresAgeCheck] = useState(false);

  // Estado arqueo de caja
  const [countedCashCop, setCountedCashCop] = useState(
    String(initialShift?.expectedCashCop ?? 0)
  );
  const [openBaseCop, setOpenBaseCop] = useState("150000");
  const [shiftNotes, setShiftNotes] = useState("");

  // Estado anular venta
  const [voidTarget, setVoidTarget] = useState<SaleDTO | null>(null);
  const [voidReason, setVoidReason] = useState("");

  async function refreshAll() {
    const requests: Promise<Response>[] = [
      fetch("/api/reports/summary"),
      fetch(`/api/products${isAdmin ? "?includeInactive=true" : ""}`),
      fetch("/api/sales?limit=30"),
      fetch("/api/cash-shifts"),
    ];
    if (isAdmin) requests.push(fetch("/api/audit?limit=60"));

    const responses = await Promise.all(requests);
    if (responses[0].ok) setSummary((await responses[0].json()).summary);
    if (responses[1].ok) setProducts((await responses[1].json()).products);
    if (responses[2].ok) setSales((await responses[2].json()).sales);
    if (responses[3].ok) {
      const shiftData = await responses[3].json();
      setCurrentShift(shiftData.currentShift);
      setShiftHistory(shiftData.history);
      if (shiftData.currentShift) {
        setCountedCashCop(String(shiftData.currentShift.expectedCashCop));
      }
    }
    if (isAdmin && responses[4]?.ok) {
      setAuditLogs((await responses[4].json()).logs);
    }
  }

  function resetProductForm() {
    setEditingProductId(null);
    setSku("");
    setName("");
    setDescription("");
    setCategory("PANADERIA");
    setPriceCop("2500");
    setStock("20");
    setMinStock("5");
    setUnitLabel("Unidad");
    setRequiresAgeCheck(false);
  }

  function startEdit(p: ProductDTO) {
    setEditingProductId(p.id);
    setSku(p.sku);
    setName(p.name);
    setDescription(p.description);
    setCategory(p.category);
    setPriceCop(String(p.priceCop));
    setStock(String(p.stock));
    setMinStock(String(p.minStock));
    setUnitLabel(p.unitLabel);
    setRequiresAgeCheck(p.requiresAgeCheck);
    setFeedback(null);
  }

  async function handleProductSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const payload = editingProductId
      ? {
          name,
          description,
          category,
          priceCop: Math.trunc(Number(priceCop)),
          stock: Math.trunc(Number(stock)),
          minStock: Math.trunc(Number(minStock)),
          unitLabel,
          requiresAgeCheck,
        }
      : {
          sku: sku.toUpperCase().trim(),
          name,
          description,
          category,
          priceCop: Math.trunc(Number(priceCop)),
          stock: Math.trunc(Number(stock)),
          minStock: Math.trunc(Number(minStock)),
          unitLabel,
          requiresAgeCheck,
        };

    const res = await fetch(
      editingProductId ? `/api/products/${editingProductId}` : "/api/products",
      {
        method: editingProductId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: data.error ?? "No se pudo guardar el producto." });
      return;
    }

    setFeedback({
      type: "ok",
      text: editingProductId
        ? `Producto "${data.product.name}" actualizado correctamente.`
        : `Producto "${data.product.name}" creado en el catálogo.`,
    });
    resetProductForm();
    await refreshAll();
  }

  async function handleVoidSale(e: FormEvent) {
    e.preventDefault();
    if (!voidTarget) return;
    setFeedback(null);

    const res = await fetch(`/api/sales/${voidTarget.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: voidReason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: data.error ?? "Error anulando la venta." });
      return;
    }
    setFeedback({
      type: "ok",
      text: `Tirilla ${voidTarget.receiptNumber} anulada y stock restaurado automáticamente.`,
    });
    setVoidTarget(null);
    setVoidReason("");
    await refreshAll();
  }

  async function handleCloseShift(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/cash-shifts/close", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        countedCashCop: Math.max(0, Math.trunc(Number(countedCashCop) || 0)),
        notes: shiftNotes.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: data.error ?? "No se pudo cerrar el turno." });
      return;
    }
    const diff = data.shift.differenceCop ?? 0;
    setFeedback({
      type: "ok",
      text: `Turno cerrado. Diferencia en caja: ${formatCOP(diff)} (${
        diff === 0 ? "Cuadre exacto" : diff > 0 ? "Sobrante" : "Faltante"
      }).`,
    });
    setShiftNotes("");
    await refreshAll();
  }

  async function handleOpenShift(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/cash-shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        openingCashCop: Math.max(0, Math.trunc(Number(openBaseCop) || 0)),
        notes: shiftNotes.trim() || "Apertura de turno desde panel de gestión",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: data.error ?? "No se pudo abrir el turno." });
      return;
    }
    setFeedback({
      type: "ok",
      text: `Nuevo turno abierto con base de ${formatCOP(data.shift.openingCashCop)}.`,
    });
    setShiftNotes("");
    await refreshAll();
  }

  return (
    <div className="min-h-screen pb-12">
      <Navbar user={user} currentShift={currentShift} />

      <main className="mx-auto max-w-7xl space-y-5 px-3 pt-5 sm:px-5">
        {/* Encabezado y pestañas */}
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-[family-name:var(--font-rotulo)] text-xl text-[#24140D] sm:text-2xl">
              TABLERO DE GESTIÓN Y CONTROL
            </h2>
            <p className="font-[family-name:var(--font-cartel)] text-sm font-semibold text-[#5C4033]">
              Ventas en tiempo real, inventario de mostrador, arqueo de caja y auditoría OWASP.
            </p>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist">
            {(
              [
                { id: "resumen", label: "Resumen", icon: TrendingUp },
                { id: "inventario", label: "Inventario", icon: PackagePlus },
                { id: "caja", label: "Arqueo Caja", icon: Wallet },
                { id: "auditoria", label: "Seguridad OWASP", icon: ShieldCheck },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                data-testid={`tab-${id}`}
                onClick={() => {
                  setTab(id);
                  setFeedback(null);
                }}
                className={`cartel-btn inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold ${
                  tab === id
                    ? "bg-[#B92B27] text-[#FFFBF2]"
                    : "bg-[#FFFBF2] text-[#24140D]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            data-testid="admin-feedback"
            className={`flex items-center gap-2 rounded-xl border-2 px-4 py-3 text-xs font-bold ${
              feedback.type === "ok"
                ? "border-[#1E6B4B] bg-[#E6F4EC] text-[#144B34]"
                : "border-[#921E1B] bg-[#FCE8E6] text-[#921E1B]"
            }`}
          >
            {feedback.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* TAB 1: RESUMEN Y VENTAS */}
        {tab === "resumen" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="cartel-card rounded-xl p-4">
                <p className="text-xs font-extrabold uppercase text-[#5C4033]">
                  Ingresos Completados
                </p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl font-bold text-[#B92B27]">
                  {formatCOP(summary.totalRevenueCop)}
                </p>
              </div>
              <div className="cartel-card rounded-xl p-4">
                <p className="text-xs font-extrabold uppercase text-[#5C4033]">
                  Ventas Registradas
                </p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl font-bold text-[#24140D]">
                  {summary.totalSalesCount}
                </p>
              </div>
              <div className="cartel-card rounded-xl p-4">
                <p className="text-xs font-extrabold uppercase text-[#5C4033]">
                  Ticket Promedio
                </p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl font-bold text-[#1E6B4B]">
                  {formatCOP(summary.averageTicketCop)}
                </p>
              </div>
              <div className="cartel-card rounded-xl p-4">
                <p className="text-xs font-extrabold uppercase text-[#5C4033]">
                  Alertas Stock Bajo
                </p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl font-bold text-[#D9820B]">
                  {summary.lowStockCount}
                </p>
              </div>
            </div>

            {/* Desglose por categoría y medio de pago */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="cartel-card rounded-xl p-4">
                <h3 className="mb-3 font-[family-name:var(--font-rotulo)] text-sm text-[#24140D]">
                  VENTAS POR LÍNEA DE PRODUCTO
                </h3>
                <div className="space-y-2.5">
                  {PRODUCT_CATEGORIES.map((cat) => {
                    const row = summary.byCategory[cat];
                    return (
                      <div
                        key={cat}
                        className="flex items-center justify-between rounded-lg border-2 border-[#24140D] bg-white px-3 py-2"
                      >
                        <div>
                          <p className="text-xs font-extrabold text-[#24140D]">
                            {CATEGORY_META[cat].label}
                          </p>
                          <p className="text-[11px] text-[#5C4033]">
                            {row.units} unidades vendidas
                          </p>
                        </div>
                        <span className="font-[family-name:var(--font-mono)] text-sm font-bold text-[#B92B27]">
                          {formatCOP(row.revenueCop)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="cartel-card rounded-xl p-4">
                <h3 className="mb-3 font-[family-name:var(--font-rotulo)] text-sm text-[#24140D]">
                  RECAUDO POR MEDIO DE PAGO
                </h3>
                <div className="space-y-2.5">
                  {(Object.keys(summary.byPaymentMethod) as PaymentMethod[]).map((pm) => (
                    <div
                      key={pm}
                      className="flex items-center justify-between rounded-lg border-2 border-[#24140D] bg-white px-3 py-2"
                    >
                      <span className="text-xs font-extrabold text-[#24140D]">
                        {PAYMENT_METHOD_LABELS[pm]}
                      </span>
                      <span className="font-[family-name:var(--font-mono)] text-sm font-bold text-[#1E6B4B]">
                        {formatCOP(summary.byPaymentMethod[pm])}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Historial de últimas ventas */}
            <div className="cartel-card overflow-hidden rounded-xl">
              <div className="flex items-center justify-between border-b-2 border-[#24140D] bg-[#24140D] px-4 py-3 text-[#FFFBF2]">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-[#F4B43A]" />
                  <h3 className="font-[family-name:var(--font-rotulo)] text-xs tracking-wide">
                    ÚLTIMAS TIRILLAS EMITIDAS
                  </h3>
                </div>
                <span className="text-xs text-[#FFE9C7]">{sales.length} registros</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b-2 border-[#24140D] bg-[#FAF3E6] font-extrabold uppercase text-[#5C4033]">
                    <tr>
                      <th className="px-3 py-2.5">Tirilla</th>
                      <th className="px-3 py-2.5">Cajero</th>
                      <th className="px-3 py-2.5">Pago</th>
                      <th className="px-3 py-2.5">Total</th>
                      <th className="px-3 py-2.5">Estado</th>
                      <th className="px-3 py-2.5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#24140D]/15 bg-white">
                    {sales.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-[#5C4033]">
                          Aún no hay ventas registradas. Registra una desde Caja POS.
                        </td>
                      </tr>
                    ) : (
                      sales.map((sale) => (
                        <tr key={sale.id} className="hover:bg-[#FFFBF2]">
                          <td className="px-3 py-2.5 font-[family-name:var(--font-mono)] font-bold">
                            {sale.receiptNumber}
                            <div className="font-[family-name:var(--font-sans)] text-[10px] font-normal text-[#5C4033]">
                              {sale.items.map((i) => `${i.quantity}× ${i.productName}`).join(", ")}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-semibold">{sale.cashierName}</td>
                          <td className="px-3 py-2.5 font-bold">
                            {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                          </td>
                          <td className="px-3 py-2.5 font-[family-name:var(--font-mono)] font-bold text-[#24140D]">
                            {formatCOP(sale.totalCop)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                                sale.status === "COMPLETADA"
                                  ? "border-[#1E6B4B] bg-[#E6F4EC] text-[#144B34]"
                                  : "border-[#921E1B] bg-[#FCE8E6] text-[#921E1B]"
                              }`}
                            >
                              {sale.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {isAdmin && sale.status === "COMPLETADA" ? (
                              <button
                                type="button"
                                onClick={() => setVoidTarget(sale)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded border-2 border-[#921E1B] bg-[#FCE8E6] px-2 py-1 text-[11px] font-bold text-[#921E1B] hover:bg-[#B92B27] hover:text-white"
                              >
                                <Ban className="h-3 w-3" />
                                Anular
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#5C4033]">—</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: INVENTARIO */}
        {tab === "inventario" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="cartel-card rounded-xl p-4">
                <h3 className="mb-3 font-[family-name:var(--font-rotulo)] text-sm text-[#B92B27]">
                  {editingProductId ? "EDITAR PRODUCTO" : "NUEVO PRODUCTO"}
                </h3>

                {!isAdmin ? (
                  <div className="rounded-lg border-2 border-[#24140D] bg-[#FAF3E6] p-4 text-xs font-semibold text-[#5C4033]">
                    <Lock className="mb-1.5 h-5 w-5 text-[#B92B27]" />
                    Solo el rol <strong>ADMIN</strong> puede crear o modificar precios e inventario
                    (Control OWASP A01 RBAC).
                  </div>
                ) : (
                  <form onSubmit={handleProductSubmit} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-extrabold uppercase">
                        SKU
                      </label>
                      <input
                        type="text"
                        required
                        disabled={editingProductId !== null}
                        value={sku}
                        onChange={(e) => setSku(e.target.value)}
                        placeholder="Ej: PAN-099"
                        className="w-full rounded-lg border-2 border-[#24140D] bg-white px-3 py-2 font-[family-name:var(--font-mono)] text-xs font-bold disabled:bg-[#FAF3E6]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-extrabold uppercase">
                        Nombre
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ej: Pan de Yuca Especial"
                        className="w-full rounded-lg border-2 border-[#24140D] bg-white px-3 py-2 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-extrabold uppercase">
                        Descripción
                      </label>
                      <input
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Recién horneado..."
                        className="w-full rounded-lg border-2 border-[#24140D] bg-white px-3 py-2 text-xs font-semibold"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold uppercase">
                          Categoría
                        </label>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value as ProductCategory)}
                          className="w-full rounded-lg border-2 border-[#24140D] bg-white px-2 py-2 text-xs font-bold"
                        >
                          {PRODUCT_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {CATEGORY_META[c].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold uppercase">
                          Unidad
                        </label>
                        <input
                          type="text"
                          required
                          value={unitLabel}
                          onChange={(e) => setUnitLabel(e.target.value)}
                          className="w-full rounded-lg border-2 border-[#24140D] bg-white px-2.5 py-2 text-xs font-semibold"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold uppercase">
                          Precio COP
                        </label>
                        <input
                          type="number"
                          min={100}
                          step={100}
                          required
                          value={priceCop}
                          onChange={(e) => setPriceCop(e.target.value)}
                          className="w-full rounded-lg border-2 border-[#24140D] bg-white px-2 py-2 font-[family-name:var(--font-mono)] text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold uppercase">
                          Stock
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={stock}
                          onChange={(e) => setStock(e.target.value)}
                          className="w-full rounded-lg border-2 border-[#24140D] bg-white px-2 py-2 font-[family-name:var(--font-mono)] text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold uppercase">
                          Mínimo
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={minStock}
                          onChange={(e) => setMinStock(e.target.value)}
                          className="w-full rounded-lg border-2 border-[#24140D] bg-white px-2 py-2 font-[family-name:var(--font-mono)] text-xs font-bold"
                        />
                      </div>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={requiresAgeCheck}
                        onChange={(e) => setRequiresAgeCheck(e.target.checked)}
                        className="h-4 w-4 accent-[#B92B27]"
                      />
                      <span>Requiere verificación mayoría de edad (+18)</span>
                    </label>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        data-testid="save-product-btn"
                        className="cartel-btn flex-1 cursor-pointer rounded-lg bg-[#B92B27] py-2.5 text-xs font-extrabold text-white"
                      >
                        {editingProductId ? "Guardar Cambios" : "Crear Producto"}
                      </button>
                      {editingProductId && (
                        <button
                          type="button"
                          onClick={resetProductForm}
                          className="cartel-btn cursor-pointer rounded-lg bg-white px-3 py-2.5 text-xs font-extrabold"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            </div>

            <div className="lg:col-span-8">
              <div className="cartel-card overflow-hidden rounded-xl">
                <div className="border-b-2 border-[#24140D] bg-[#24140D] px-4 py-3 text-[#FFFBF2]">
                  <h3 className="font-[family-name:var(--font-rotulo)] text-xs">
                    CATÁLOGO E INVENTARIO ({products.length} PRODUCTOS)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b-2 border-[#24140D] bg-[#FAF3E6] font-extrabold uppercase text-[#5C4033]">
                      <tr>
                        <th className="px-3 py-2.5">SKU</th>
                        <th className="px-3 py-2.5">Producto</th>
                        <th className="px-3 py-2.5">Categoría</th>
                        <th className="px-3 py-2.5">Precio</th>
                        <th className="px-3 py-2.5">Stock</th>
                        {isAdmin && <th className="px-3 py-2.5 text-right">Editar</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#24140D]/15 bg-white">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FFFBF2]">
                          <td className="px-3 py-2 font-[family-name:var(--font-mono)] font-bold">
                            {p.sku}
                          </td>
                          <td className="px-3 py-2 font-bold">
                            {p.name}
                            {p.requiresAgeCheck && (
                              <span className="ml-1.5 rounded bg-[#B92B27] px-1 py-0.5 text-[9px] text-white">
                                +18
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">{CATEGORY_META[p.category].label}</td>
                          <td className="px-3 py-2 font-[family-name:var(--font-mono)] font-bold">
                            {formatCOP(p.priceCop)}
                          </td>
                          <td className="px-3 py-2 font-[family-name:var(--font-mono)] font-bold">
                            <span
                              className={
                                p.stock <= p.minStock ? "text-[#B92B27]" : "text-[#1E6B4B]"
                              }
                            >
                              {p.stock}
                            </span>{" "}
                            <span className="text-[10px] font-normal text-[#5C4033]">
                              (mín {p.minStock})
                            </span>
                          </td>
                          {isAdmin && (
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => startEdit(p)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded border-2 border-[#24140D] bg-[#FAF3E6] px-2 py-1 text-[11px] font-bold hover:bg-[#FFF1D6]"
                              >
                                <Pencil className="h-3 w-3" />
                                Editar
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ARQUEO DE CAJA */}
        {tab === "caja" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="cartel-card rounded-xl p-5">
                {currentShift ? (
                  <form onSubmit={handleCloseShift} className="space-y-4">
                    <h3 className="font-[family-name:var(--font-rotulo)] text-sm text-[#B92B27]">
                      CERRAR TURNO Y ARQUEO DE CAJA
                    </h3>
                    <div className="space-y-1.5 rounded-xl border-2 border-[#24140D] bg-[#FAF3E6] p-3.5 font-[family-name:var(--font-mono)] text-xs">
                      <div className="flex justify-between">
                        <span>Base inicial:</span>
                        <strong>{formatCOP(currentShift.openingCashCop)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Ventas efectivo:</span>
                        <strong>{formatCOP(currentShift.cashSalesCop)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Ventas digitales (Nequi/Davi/Tarj):</span>
                        <strong>{formatCOP(currentShift.digitalSalesCop)}</strong>
                      </div>
                      <div className="flex justify-between border-t border-dashed border-[#24140D] pt-1.5 text-sm font-bold text-[#1E6B4B]">
                        <span>Efectivo esperado en cajón:</span>
                        <span>{formatCOP(currentShift.expectedCashCop)}</span>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-extrabold uppercase">
                        Efectivo contado físicamente (COP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        data-testid="close-shift-counted-input"
                        value={countedCashCop}
                        onChange={(e) => setCountedCashCop(e.target.value)}
                        className="w-full rounded-lg border-2 border-[#24140D] bg-white px-3 py-2.5 font-[family-name:var(--font-mono)] text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-extrabold uppercase">
                        Observaciones del cierre
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={shiftNotes}
                        onChange={(e) => setShiftNotes(e.target.value)}
                        placeholder="Ej: Cuadre perfecto de turno mañana"
                        className="w-full rounded-lg border-2 border-[#24140D] bg-white px-3 py-2 text-xs font-semibold"
                      />
                    </div>

                    <button
                      type="submit"
                      data-testid="close-shift-btn"
                      className="cartel-btn w-full cursor-pointer rounded-xl bg-[#24140D] py-3 font-[family-name:var(--font-rotulo)] text-xs text-[#FFFBF2]"
                    >
                      CERRAR TURNO DE CAJA
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleOpenShift} className="space-y-4">
                    <h3 className="font-[family-name:var(--font-rotulo)] text-sm text-[#1E6B4B]">
                      ABRIR NUEVO TURNO DE CAJA
                    </h3>
                    <div>
                      <label className="mb-1 block text-xs font-extrabold uppercase">
                        Base inicial en efectivo (COP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        required
                        data-testid="open-shift-base-input"
                        value={openBaseCop}
                        onChange={(e) => setOpenBaseCop(e.target.value)}
                        className="w-full rounded-lg border-2 border-[#24140D] bg-white px-3 py-2.5 font-[family-name:var(--font-mono)] text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-extrabold uppercase">
                        Nota de apertura
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={shiftNotes}
                        onChange={(e) => setShiftNotes(e.target.value)}
                        placeholder="Turno mañana / tarde"
                        className="w-full rounded-lg border-2 border-[#24140D] bg-white px-3 py-2 text-xs font-semibold"
                      />
                    </div>
                    <button
                      type="submit"
                      data-testid="open-shift-btn"
                      className="cartel-btn w-full cursor-pointer rounded-xl bg-[#1E6B4B] py-3 font-[family-name:var(--font-rotulo)] text-xs text-white"
                    >
                      ABRIR TURNO
                    </button>
                  </form>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="cartel-card overflow-hidden rounded-xl">
                <div className="border-b-2 border-[#24140D] bg-[#24140D] px-4 py-3 text-[#FFFBF2]">
                  <h3 className="font-[family-name:var(--font-rotulo)] text-xs">
                    HISTORIAL DE TURNOS Y ARQUEOS
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b-2 border-[#24140D] bg-[#FAF3E6] font-extrabold uppercase text-[#5C4033]">
                      <tr>
                        <th className="px-3 py-2.5">Turno</th>
                        <th className="px-3 py-2.5">Estado</th>
                        <th className="px-3 py-2.5">Base</th>
                        <th className="px-3 py-2.5">Esperado</th>
                        <th className="px-3 py-2.5">Contado</th>
                        <th className="px-3 py-2.5">Diferencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#24140D]/15 bg-white font-[family-name:var(--font-mono)]">
                      {shiftHistory.map((sh) => (
                        <tr key={sh.id}>
                          <td className="px-3 py-2 font-bold">#{sh.id}</td>
                          <td className="px-3 py-2 font-[family-name:var(--font-sans)] font-bold">
                            {sh.status}
                          </td>
                          <td className="px-3 py-2">{formatCOP(sh.openingCashCop)}</td>
                          <td className="px-3 py-2">{formatCOP(sh.expectedCashCop)}</td>
                          <td className="px-3 py-2">
                            {sh.countedCashCop !== null ? formatCOP(sh.countedCashCop) : "—"}
                          </td>
                          <td className="px-3 py-2 font-bold">
                            {sh.differenceCop !== null ? formatCOP(sh.differenceCop) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: AUDITORÍA & OWASP TOP 10 */}
        {tab === "auditoria" && (
          <div className="space-y-5">
            <div className="cartel-card rounded-xl p-4">
              <div className="mb-3 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#1E6B4B]" />
                <h3 className="font-[family-name:var(--font-rotulo)] text-sm text-[#24140D]">
                  MATRIZ DE CONTROLES OWASP TOP 10 ACTIVOS
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {OWASP_CONTROLS.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border-2 border-[#24140D] bg-white p-2.5 text-xs"
                  >
                    <span className="mr-1.5 rounded bg-[#1E6B4B] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[10px] font-bold text-white">
                      {c.id}
                    </span>
                    <strong className="text-[#24140D]">{c.name}</strong>
                    <p className="mt-1 text-[11px] text-[#5C4033]">{c.status}</p>
                  </div>
                ))}
              </div>
            </div>

            {!isAdmin ? (
              <div className="cartel-card rounded-xl p-6 text-center text-xs font-bold text-[#921E1B]">
                <Lock className="mx-auto mb-2 h-6 w-6" />
                Acceso restringido: los registros de auditoría de seguridad solo pueden ser
                consultados por el rol ADMIN.
              </div>
            ) : (
              <div className="cartel-card overflow-hidden rounded-xl">
                <div className="flex items-center gap-2 border-b-2 border-[#24140D] bg-[#24140D] px-4 py-3 text-[#FFFBF2]">
                  <ClipboardList className="h-4 w-4 text-[#F4B43A]" />
                  <h3 className="font-[family-name:var(--font-rotulo)] text-xs">
                    BITÁCORA DE AUDITORÍA (OWASP A09)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b-2 border-[#24140D] bg-[#FAF3E6] font-extrabold uppercase text-[#5C4033]">
                      <tr>
                        <th className="px-3 py-2.5">Evento</th>
                        <th className="px-3 py-2.5">Actor</th>
                        <th className="px-3 py-2.5">Entidad</th>
                        <th className="px-3 py-2.5">IP</th>
                        <th className="px-3 py-2.5">Detalle sanitizado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#24140D]/15 bg-white font-[family-name:var(--font-mono)] text-[11px]">
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-3 py-2 font-bold text-[#B92B27]">{log.action}</td>
                          <td className="px-3 py-2">{log.actorUsername}</td>
                          <td className="px-3 py-2">
                            {log.entityType}
                            {log.entityId ? `#${log.entityId}` : ""}
                          </td>
                          <td className="px-3 py-2">{log.ipAddress ?? "—"}</td>
                          <td className="max-w-xs truncate px-3 py-2 text-[#5C4033]">
                            {log.metadataJson ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modal de Anulación de Venta */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#24140D]/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleVoidSale}
            className="cartel-card w-full max-w-md space-y-4 rounded-xl p-5"
          >
            <h3 className="font-[family-name:var(--font-rotulo)] text-base text-[#B92B27]">
              ANULAR TIRILLA {voidTarget.receiptNumber}
            </h3>
            <p className="text-xs font-medium text-[#5C4033]">
              Esta acción devolverá automáticamente los productos al inventario y quedará registrada
              en la bitácora de auditoría.
            </p>
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase">
                Motivo obligatorio (mín. 5 caracteres)
              </label>
              <input
                type="text"
                required
                minLength={5}
                maxLength={200}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Ej: Error de digitación en cantidad"
                className="w-full rounded-lg border-2 border-[#24140D] bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setVoidTarget(null);
                  setVoidReason("");
                }}
                className="cartel-btn flex-1 cursor-pointer rounded-lg bg-white py-2 text-xs font-extrabold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="cartel-btn flex-1 cursor-pointer rounded-lg bg-[#B92B27] py-2 text-xs font-extrabold text-white"
              >
                Confirmar Anulación
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
