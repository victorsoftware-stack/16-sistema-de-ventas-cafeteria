"use client";

import { CheckCircle2, Printer, ShieldAlert, X } from "lucide-react";
import { formatCOP } from "@/domain/money";
import { PAYMENT_METHOD_LABELS, type SaleDTO } from "@/domain/types";

interface ReceiptModalProps {
  sale: SaleDTO;
  onClose: () => void;
}

export function ReceiptModal({ sale, onClose }: ReceiptModalProps) {
  const formattedDate = new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(sale.createdAt));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#24140D]/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      data-testid="receipt-modal"
    >
      <div className="cartel-card relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-xl p-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar tirilla"
          className="absolute right-3 top-3 rounded-lg border-2 border-[#24140D] bg-[#FAF3E6] p-1 text-[#24140D] hover:bg-[#FCE8E6]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-2 text-[#1E6B4B]">
          <CheckCircle2 className="h-6 w-6 shrink-0" />
          <h2
            id="receipt-modal-title"
            className="font-[family-name:var(--font-rotulo)] text-base text-[#24140D]"
          >
            ¡VENTA REGISTRADA!
          </h2>
        </div>

        {/* Tirilla térmica 80mm */}
        <div
          id="tirilla-imprimible"
          className="rounded-lg border-2 border-dashed border-[#24140D] bg-white p-4 font-[family-name:var(--font-mono)] text-xs text-[#24140D]"
        >
          <div className="text-center">
            <p className="font-[family-name:var(--font-rotulo)] text-sm text-[#B92B27]">
              LA ESQUINA DEL TINTO
            </p>
            <p className="text-[11px] font-semibold">
              Panadería · Pastelería · Cigarrería
            </p>
            <p className="text-[10px] text-[#5C4033]">
              NIT 901.458.210-7 · Régimen Simple · Bogotá D.C.
            </p>
          </div>

          <div className="my-2.5 border-t border-dashed border-[#24140D]" />

          <div className="space-y-0.5 text-[11px]">
            <div className="flex justify-between">
              <span>Tirilla:</span>
              <strong data-testid="receipt-number">{sale.receiptNumber}</strong>
            </div>
            <div className="flex justify-between">
              <span>Fecha:</span>
              <span>{formattedDate}</span>
            </div>
            <div className="flex justify-between">
              <span>Atendió:</span>
              <span className="truncate max-w-[180px]">{sale.cashierName}</span>
            </div>
            <div className="flex justify-between">
              <span>Pago:</span>
              <strong>{PAYMENT_METHOD_LABELS[sale.paymentMethod]}</strong>
            </div>
          </div>

          <div className="my-2.5 border-t border-dashed border-[#24140D]" />

          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-[#24140D]/30 text-left">
                <th className="pb-1">Cant</th>
                <th className="pb-1">Producto</th>
                <th className="pb-1 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dotted divide-[#24140D]/20">
              {sale.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-1 pr-2 font-bold">{item.quantity}x</td>
                  <td className="py-1 pr-2">
                    <div>{item.productName}</div>
                    <div className="text-[10px] text-[#5C4033]">
                      {formatCOP(item.unitPriceCop)} c/u
                    </div>
                  </td>
                  <td className="py-1 text-right font-semibold">
                    {formatCOP(item.subtotalCop)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="my-2.5 border-t border-dashed border-[#24140D]" />

          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span>{formatCOP(sale.subtotalCop)}</span>
            </div>
            {sale.discountCop > 0 && (
              <div className="flex justify-between text-[#B92B27]">
                <span>Descuento:</span>
                <span>-{formatCOP(sale.discountCop)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#24140D] pt-1 text-sm font-bold">
              <span>TOTAL COP:</span>
              <span data-testid="receipt-total">{formatCOP(sale.totalCop)}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span>Recibido:</span>
              <span>{formatCOP(sale.amountReceivedCop)}</span>
            </div>
            <div className="flex justify-between text-xs font-bold text-[#1E6B4B]">
              <span>Vueltas / Cambio:</span>
              <span data-testid="receipt-change">{formatCOP(sale.changeCop)}</span>
            </div>
          </div>

          {sale.ageVerified && (
            <div className="mt-2.5 flex items-center justify-center gap-1 rounded border border-[#24140D] bg-[#FFF4E0] px-2 py-1 text-[10px] font-bold">
              <ShieldAlert className="h-3.5 w-3.5 text-[#B92B27]" />
              <span>VERIFICACIÓN +18 CONFIRMADA EN CAJA</span>
            </div>
          )}

          {sale.notes && (
            <p className="mt-2 text-[10px] text-[#5C4033]">
              Nota: {sale.notes}
            </p>
          )}

          <p className="mt-3 text-center text-[10px] font-semibold">
            ¡Gracias vecino por apoyar el comercio de barrio!
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => window.print()}
            className="cartel-btn flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#FAF3E6] px-4 py-2.5 text-sm font-bold text-[#24140D]"
          >
            <Printer className="h-4 w-4" />
            Imprimir Tirilla
          </button>
          <button
            type="button"
            onClick={onClose}
            data-testid="receipt-new-sale-btn"
            className="cartel-btn flex flex-1 cursor-pointer items-center justify-center rounded-lg bg-[#B92B27] px-4 py-2.5 text-sm font-bold text-[#FFFBF2] hover:bg-[#921E1B]"
          >
            Nueva Venta
          </button>
        </div>
      </div>
    </div>
  );
}
