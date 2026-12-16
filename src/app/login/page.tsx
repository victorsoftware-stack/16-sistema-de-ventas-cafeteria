"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Coffee, KeyRound, Lock, ShieldCheck, UserCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo iniciar sesión.");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Error de conexión con el servidor.");
      setLoading(false);
    }
  }

  function fillDemo(role: "admin" | "cajero") {
    setError(null);
    if (role === "admin") {
      setUsername("admin");
      setPassword("AdminTinto2026!");
    } else {
      setUsername("cajero");
      setPassword("CajeroTinto2026!");
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="cartel-card w-full max-w-md overflow-hidden rounded-2xl">
        {/* Toldo superior */}
        <div className="toldo-stripe h-4 w-full border-b-2 border-[#24140D]" />

        {/* Letrero clásico de panadería */}
        <div className="border-b-2 border-[#24140D] bg-[#B92B27] px-6 py-5 text-center text-[#FFFBF2]">
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#24140D] bg-[#FFFBF2] text-[#B92B27] shadow-[3px_3px_0px_#24140D]">
            <Coffee className="h-8 w-8" />
          </div>
          <h1 className="font-[family-name:var(--font-rotulo)] text-2xl tracking-wide sm:text-3xl">
            LA ESQUINA DEL TINTO
          </h1>
          <p className="mt-1 font-[family-name:var(--font-cartel)] text-sm font-semibold text-[#FFE9C7]">
            Panadería · Pastelería · Bebidas · Cigarrería
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#24140D]"
            >
              Usuario de Caja
            </label>
            <div className="relative">
              <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C4033]" />
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ej: admin o cajero"
                className="w-full rounded-lg border-2 border-[#24140D] bg-white py-2.5 pl-9 pr-3 text-sm font-semibold text-[#24140D] placeholder:text-[#5C4033]/50 focus:outline-none focus:ring-2 focus:ring-[#D9820B]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#24140D]"
            >
              Contraseña
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C4033]" />
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingresa tu clave de turno"
                className="w-full rounded-lg border-2 border-[#24140D] bg-white py-2.5 pl-9 pr-3 text-sm font-semibold text-[#24140D] placeholder:text-[#5C4033]/50 focus:outline-none focus:ring-2 focus:ring-[#D9820B]"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              data-testid="login-error"
              className="rounded-lg border-2 border-[#921E1B] bg-[#FCE8E6] px-3 py-2 text-xs font-bold text-[#921E1B]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            data-testid="login-submit"
            className="cartel-btn w-full cursor-pointer rounded-xl bg-[#B92B27] py-3 font-[family-name:var(--font-rotulo)] text-base tracking-wide text-[#FFFBF2] hover:bg-[#921E1B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "VERIFICANDO..." : "ABRIR MOSTRADOR"}
          </button>

          {/* Accesos rápidos de demostración */}
          <div className="rounded-xl border-2 border-dashed border-[#24140D]/50 bg-[#FAF3E6] p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#5C4033]">
              <KeyRound className="h-3.5 w-3.5 text-[#D9820B]" />
              <span>Usuarios de prueba (Roles RBAC)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo("admin")}
                data-testid="fill-admin-btn"
                className="cursor-pointer rounded-lg border-2 border-[#24140D] bg-[#FFFBF2] px-2.5 py-1.5 text-left text-xs font-bold hover:bg-[#FFF0D1]"
              >
                <span className="block text-[#B92B27]">ADMIN</span>
                <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#5C4033]">
                  admin
                </span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("cajero")}
                data-testid="fill-cajero-btn"
                className="cursor-pointer rounded-lg border-2 border-[#24140D] bg-[#FFFBF2] px-2.5 py-1.5 text-left text-xs font-bold hover:bg-[#E6F4EC]"
              >
                <span className="block text-[#1E6B4B]">CAJERO</span>
                <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#5C4033]">
                  cajero
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] font-semibold text-[#5C4033]">
            <ShieldCheck className="h-4 w-4 text-[#1E6B4B]" />
            <span>Protegido con controles OWASP Top 10 · Sesiones HttpOnly</span>
          </div>
        </form>
      </div>
    </main>
  );
}
