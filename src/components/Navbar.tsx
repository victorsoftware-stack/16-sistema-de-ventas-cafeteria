"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Coffee, LayoutDashboard, LogOut, ShieldCheck, Store } from "lucide-react";
import { formatCOP } from "@/domain/money";
import type { CashShiftDTO, SessionUser } from "@/domain/types";

interface NavbarProps {
  user: SessionUser;
  currentShift: CashShiftDTO | null;
}

export function Navbar({ user, currentShift }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#24140D] bg-[#FFFBF2]">
      {/* Toldo clásico rojo y crema */}
      <div className="toldo-stripe h-2.5 w-full border-b-2 border-[#24140D]" />

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-5">
        {/* Rótulo del negocio */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-[#24140D] bg-[#B92B27] text-[#FFFBF2] shadow-[2px_2px_0px_#24140D] transition-transform group-hover:-rotate-3">
            <Coffee className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="font-[family-name:var(--font-rotulo)] text-base leading-tight tracking-wide text-[#B92B27] sm:text-xl">
              LA ESQUINA DEL TINTO
            </h1>
            <p className="font-[family-name:var(--font-cartel)] text-xs font-semibold text-[#5C4033] truncate">
              Panadería · Pastelería · Bebidas · Cigarrería
            </p>
          </div>
        </Link>

        {/* Estado de turno + Navegación */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            data-testid="shift-status-pill"
            className={`hidden items-center gap-1.5 rounded-full border-2 border-[#24140D] px-3 py-1 text-xs font-bold md:flex ${
              currentShift
                ? "bg-[#E6F4EC] text-[#144B34]"
                : "bg-[#FCE8E6] text-[#921E1B]"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                currentShift ? "bg-[#1E6B4B]" : "bg-[#B92B27]"
              }`}
            />
            {currentShift ? (
              <span>
                Caja abierta · Esperado:{" "}
                <strong className="font-[family-name:var(--font-mono)]">
                  {formatCOP(currentShift.expectedCashCop)}
                </strong>
              </span>
            ) : (
              <span>Caja cerrada</span>
            )}
          </div>

          <nav className="flex items-center gap-1.5" aria-label="Navegación principal">
            <Link
              href="/"
              className={`cartel-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold sm:text-sm ${
                pathname === "/"
                  ? "bg-[#B92B27] text-[#FFFBF2]"
                  : "bg-[#FFFBF2] text-[#24140D] hover:bg-[#FAF3E6]"
              }`}
            >
              <Store className="h-4 w-4" />
              <span>Caja POS</span>
            </Link>

            <Link
              href="/admin"
              className={`cartel-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold sm:text-sm ${
                pathname.startsWith("/admin")
                  ? "bg-[#24140D] text-[#FFFBF2]"
                  : "bg-[#FFFBF2] text-[#24140D] hover:bg-[#FAF3E6]"
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Gestión</span>
            </Link>
          </nav>

          <div className="hidden items-center gap-1.5 rounded-lg border-2 border-[#24140D] bg-[#FAF3E6] px-2.5 py-1 text-xs font-semibold sm:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1E6B4B]" />
            <span className="max-w-[130px] truncate">{user.username}</span>
            <span className="rounded bg-[#24140D] px-1.5 py-0.5 text-[10px] font-bold text-[#FFFBF2]">
              {user.role}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            data-testid="logout-btn"
            className="cartel-btn inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#FAF3E6] px-2.5 py-1.5 text-xs font-bold text-[#24140D] hover:bg-[#FCE8E6] hover:text-[#921E1B]"
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>
    </header>
  );
}
