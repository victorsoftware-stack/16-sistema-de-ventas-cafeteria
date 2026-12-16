import { expect, test, type Page } from "@playwright/test";

async function loginAs(page: Page, role: "admin" | "cajero") {
  await page.goto("/login");
  await page.getByTestId(role === "admin" ? "fill-admin-btn" : "fill-cajero-btn").click();
  await page.getByTestId("login-submit").click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 15000 });
  await expect(page.getByText("LA ESQUINA DEL TINTO")).toBeVisible();
}

async function openCartIfMobile(page: Page) {
  const mobileBtn = page.getByTestId("open-mobile-cart-btn");
  if (await mobileBtn.isVisible()) {
    await mobileBtn.click();
  }
}

test.describe("Pruebas Funcionales, Responsivas y Seguridad HTTP — La Esquina del Tinto", () => {
  test("redirecciona usuarios anónimos a /login y aplica cabeceras HTTP OWASP A05", async ({
    page,
    request,
  }) => {
    const pageRes = await page.goto("/");
    expect(page.url()).toContain("/login");

    // Verificar cabeceras de seguridad HTTP
    const headers = pageRes?.headers() ?? {};
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-powered-by"]).toBeUndefined();

    // API protegida sin sesión debe retornar 401
    const unauthSale = await request.post("/api/sales", {
      data: { items: [{ productId: 1, quantity: 1 }], paymentMethod: "EFECTIVO" },
    });
    expect(unauthSale.status()).toBe(401);

    const unauthAudit = await request.get("/api/audit");
    expect(unauthAudit.status()).toBe(401);

    // SQL Injection en búsqueda de productos -> parametrizado, retorna 200 con lista vacía
    const sqliRes = await request.get(
      "/api/products?search=' OR 1=1; DROP TABLE products; --"
    );
    expect(sqliRes.status()).toBe(200);
    const sqliJson = await sqliRes.json();
    expect(sqliJson.products).toEqual([]);
  });

  test("flujo completo de venta en efectivo (Panadería + Bebidas) con vueltas y tirilla responsiva", async ({
    page,
  }) => {
    await loginAs(page, "cajero");

    // Verificar responsividad: cero desbordamiento horizontal en escritorio y móvil
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    });
    expect(hasHorizontalOverflow).toBe(false);

    // Filtrar Panadería y agregar Pandebono ($ 2.800)
    await page.getByTestId("cat-PANADERIA").click();
    await page.getByTestId("product-card-PAN-001").click();

    // Filtrar Bebidas y agregar Tinto Campesino ($ 2.000)
    await page.getByTestId("cat-BEBIDAS").click();
    await page.getByTestId("product-card-BEB-001").click();

    await openCartIfMobile(page);

    // Total esperado: $ 4.800
    await expect(page.getByTestId("cart-total-cop").last()).toContainText("$ 4.800");

    // Pagar con billete rápido de $ 10.000 -> vueltas $ 5.200
    await page.getByTestId("bill-10000").last().click();
    await expect(page.getByTestId("cart-change-cop").last()).toContainText("$ 5.200");

    // Cobrar y verificar tirilla POS 80mm
    await page.getByTestId("checkout-submit-btn").last().click();
    await expect(page.getByTestId("receipt-modal")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("receipt-number")).toContainText("ET-");
    await expect(page.getByTestId("receipt-total")).toContainText("$ 4.800");
    await expect(page.getByTestId("receipt-change")).toContainText("$ 5.200");

    await page.getByTestId("receipt-new-sale-btn").click();
    await expect(page.getByTestId("receipt-modal")).toBeHidden();
  });

  test("exige verificación +18 para Cigarrería y permite cobro por Nequi al confirmarla", async ({
    page,
  }) => {
    await loginAs(page, "cajero");

    // Filtrar Cigarrería y agregar Cajetilla Clásica x10 ($ 7.500, +18)
    await page.getByTestId("cat-CIGARRERIA").click();
    await page.getByTestId("product-card-CIG-002").click();

    await openCartIfMobile(page);

    // Seleccionar pago digital Nequi
    await page.getByTestId("payment-NEQUI").last().click();

    // Intentar cobrar SIN confirmar mayoría de edad (+18)
    await page.getByTestId("checkout-submit-btn").last().click();
    await expect(page.getByTestId("pos-error").last()).toContainText("+18");

    // Marcar verificación +18 y cobrar exitosamente
    await page.getByTestId("age-check-checkbox").last().check();
    await page.getByTestId("checkout-submit-btn").last().click();

    await expect(page.getByTestId("receipt-modal")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("receipt-modal")).toContainText("VERIFICACIÓN +18 CONFIRMADA");
    await page.getByTestId("receipt-new-sale-btn").click();
  });

  test("valida RBAC (CAJERO vs ADMIN), bloqueo CSRF/SSRF y panel administrativo OWASP", async ({
    page,
  }) => {
    // 1. CAJERO no puede crear productos ni consultar auditoría de seguridad (OWASP A01)
    await loginAs(page, "cajero");

    const cajeroCreateProd = await page.request.post("/api/products", {
      data: {
        sku: "HACK-01",
        name: "No autorizado",
        category: "PANADERIA",
        priceCop: 1000,
        stock: 5,
      },
    });
    expect(cajeroCreateProd.status()).toBe(403);

    const cajeroAudit = await page.request.get("/api/audit");
    expect(cajeroAudit.status()).toBe(403);

    // 2. Bloqueo CSRF cross-origin (OWASP A08)
    const csrfAttempt = await page.request.post("/api/sales", {
      headers: {
        origin: "https://evil-attacker.example",
      },
      data: {
        items: [{ productId: 1, quantity: 1 }],
        paymentMethod: "NEQUI",
      },
    });
    expect(csrfAttempt.status()).toBe(403);

    // 3. Cerrar sesión y entrar como ADMIN
    await page.getByTestId("logout-btn").click();
    await page.waitForURL((url) => url.pathname === "/login");

    await loginAs(page, "admin");

    // SSRF bloqueado al intentar crear producto con URL de metadata AWS (OWASP A10)
    const ssrfAttempt = await page.request.post("/api/products", {
      data: {
        sku: "SSRF-01",
        name: "Imagen SSRF",
        category: "BEBIDAS",
        priceCop: 2000,
        stock: 5,
        imageUrl: "http://169.254.169.254/latest/meta-data/",
      },
    });
    expect(ssrfAttempt.status()).toBe(400);
    const ssrfJson = await ssrfAttempt.json();
    expect(ssrfJson.code).toBe("SSRF_REJECTED");

    // 4. Verificar panel /admin y pestañas de gestión + auditoría OWASP
    await page.goto("/admin");
    await expect(page.getByText("TABLERO DE GESTIÓN Y CONTROL")).toBeVisible();

    await page.getByTestId("tab-inventario").click();
    await expect(page.getByText("CATÁLOGO E INVENTARIO")).toBeVisible();

    await page.getByTestId("tab-caja").click();
    await expect(page.getByText("HISTORIAL DE TURNOS Y ARQUEOS")).toBeVisible();

    await page.getByTestId("tab-auditoria").click();
    await expect(page.getByText("MATRIZ DE CONTROLES OWASP TOP 10 ACTIVOS")).toBeVisible();
    await expect(page.getByText("BITÁCORA DE AUDITORÍA (OWASP A09)")).toBeVisible();
  });
});
