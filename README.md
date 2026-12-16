# La Esquina del Tinto — Sistema POS de Panadería, Pastelería, Cafetería y Cigarrería

Sistema de ventas (POS) responsivo de código abierto y 100 % gratuito para una cafetería, panadería, pastelería y cigarrería de barrio colombiana, diseñado con **gráfica y tipografía popular de barrio**, arquitectura modular en capas, base de datos serverless **Neon Postgres**, pruebas de integración, pruebas funcionales E2E (**Playwright**) y verificación automatizada de controles **OWASP Top 10**.

---

## Stack Tecnológico (100 % Gratis)

- **Framework Full-Stack:** Next.js 16 (App Router + `proxy.ts`), React 19, TypeScript estricto
- **Estilos y Tipografía de Barrio:** Tailwind CSS v4 + Google Fonts auto-hospedadas (`Bungee` para rótulos de panadería, `Fraunces` para lemas artesanales, `Plus Jakarta Sans` para operación táctil y `JetBrains Mono` para precios COP y tirillas de 80 mm)
- **Base de Datos:** Neon Postgres (Plan Free vía Vercel Marketplace) + Drizzle ORM + `@neondatabase/serverless`
- **Seguridad:** Validación estricta con Zod, contraseñas con `scrypt` + sal aleatoria, sesiones JWT HS256 en cookies `HttpOnly/Secure/SameSite`, rate limiting, validación CSRF y cabeceras HTTP seguras (CSP, X-Frame-Options, nosniff)
- **Pruebas:** Vitest (integración y seguridad OWASP Top 10) + Playwright (pruebas funcionales y responsivas en escritorio y móvil)
- **CI/CD & Despliegue:** GitHub Actions + Vercel Hobby (Gratis)

---

## Arquitectura Modular (Clean Architecture ligera)

```text
src/
├── domain/          # Reglas puras (aritmética COP, vueltas, RBAC, control +18, validación SSRF)
├── application/     # Casos de uso (Auth, Productos, Ventas atómicas SQL, Arqueo de Caja)
├── infrastructure/  # Drizzle + Neon Postgres, crypto/scrypt, JWT, rate-limit, CSRF, auditoría
├── app/
│   ├── api/         # Route Handlers REST autenticados y validados
│   ├── login/       # Ingreso con roles RBAC
│   ├── admin/       # Tablero de gestión, inventario, arqueo de caja y auditoría OWASP
│   └── page.tsx     # Caja POS táctil responsiva + tirilla imprimible 80 mm
└── proxy.ts         # Protección de rutas y trazabilidad X-Request-Id
tests/
├── integration/     # Pruebas de dominio, transacciones SQL en Neon y API
├── security/        # Matriz automatizada OWASP Top 10 (A01–A10)
└── e2e/             # Pruebas funcionales y responsivas (Desktop Chrome + Pixel 7 Mobile)
```

---

## Cobertura de Seguridad OWASP Top 10

| Categoría | Control implementado |
| :--- | :--- |
| **A01 Broken Access Control** | RBAC (`ADMIN` vs `CAJERO`) en servidor + precios calculados únicamente desde PostgreSQL |
| **A02 Cryptographic Failures** | Hash `scrypt` con sal aleatoria + comparación `timingSafeEqual` + cookies `HttpOnly/SameSite/Secure` |
| **A03 Injection** | Consultas 100 % parametrizadas con Drizzle ORM + validación estricta Zod |
| **A04 Insecure Design** | Descuento de stock atómico (`WHERE stock >= qty`), verificación obligatoria `+18` en cigarrería y motivo obligatorio para anular |
| **A05 Security Misconfiguration** | Cabeceras `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` y `poweredByHeader: false` |
| **A06 Vulnerable Components** | Auditoría `npm audit --audit-level=high` en GitHub Actions |
| **A07 Auth Failures** | Rate limiting en login (`429 Too Many Requests`), mensajes genéricos y protección contra enumeración temporal |
| **A08 Data Integrity Failures** | Validación de origen CSRF en mutaciones y rechazo `.strict()` de campos manipulados (mass assignment) |
| **A09 Logging & Monitoring** | Tabla `audit_logs` persistente con redacción automática de secretos/contraseñas |
| **A10 SSRF** | Lista blanca estricta de URLs de imágenes y bloqueo de IPs privadas / metadata cloud (`169.254.169.254`, `127.0.0.1`) |

---

## Usuarios iniciales (Seed)

- **Administrador (`ADMIN`):** usuario `admin` / clave `AdminTinto2026!`
- **Cajero (`CAJERO`):** usuario `cajero` / clave `CajeroTinto2026!`

*(Sobrescribibles mediante `SEED_ADMIN_PASSWORD` y `SEED_CAJERO_PASSWORD` antes de ejecutar `npm run db:seed`.)*

---

## Scripts disponibles

```bash
npm run dev              # Servidor de desarrollo local
npm run db:push          # Aplica el esquema Drizzle en Neon Postgres
npm run db:seed          # Carga usuarios iniciales, 31 productos y turno de caja
npm run typecheck        # Verificación estricta de TypeScript
npm run lint             # Análisis estático con ESLint
npm run test:integration # Pruebas de integración (Vitest)
npm run test:security    # Pruebas de seguridad OWASP Top 10 (Vitest)
npm run test:e2e         # Pruebas funcionales y responsivas (Playwright)
npm run build            # Compilación de producción Next.js
```
