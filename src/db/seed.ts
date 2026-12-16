import { eq } from "drizzle-orm";
import { getDb, closeTxPool } from "./index";
import { cashShifts, products, users } from "./schema";
import { hashPassword } from "../infrastructure/security/password";

const SEED_USERS = [
  {
    username: "admin",
    fullName: "Don Carlos Méndez (Administrador)",
    role: "ADMIN" as const,
    password: process.env.SEED_ADMIN_PASSWORD ?? "AdminTinto2026!",
  },
  {
    username: "cajero",
    fullName: "Valentina Rojas (Cajera Turno Mañana)",
    role: "CAJERO" as const,
    password: process.env.SEED_CAJERO_PASSWORD ?? "CajeroTinto2026!",
  },
];

const SEED_PRODUCTS = [
  // PANADERÍA
  {
    sku: "PAN-001",
    name: "Pandebono Valluno",
    description: "Queso costeño y almidón de yuca recién horneado",
    category: "PANADERIA",
    priceCop: 2800,
    stock: 48,
    minStock: 10,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAN-002",
    name: "Almojábana de Maíz",
    description: "Tradicional con cuajada fresca y toque tibio",
    category: "PANADERIA",
    priceCop: 2600,
    stock: 40,
    minStock: 10,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAN-003",
    name: "Pan Aliñado de Barrio",
    description: "Mantequilla campesina, dorado por fuera y suave por dentro",
    category: "PANADERIA",
    priceCop: 1500,
    stock: 60,
    minStock: 15,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAN-004",
    name: "Pan de Queso",
    description: "Relleno generoso de queso doble crema",
    category: "PANADERIA",
    priceCop: 3200,
    stock: 35,
    minStock: 8,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAN-005",
    name: "Roscón de Bocadillo",
    description: "Relleno de guayaba veleña y azúcar cristalizada",
    category: "PANADERIA",
    priceCop: 3000,
    stock: 30,
    minStock: 8,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAN-006",
    name: "Mogolla Integral",
    description: "Con salvado de trigo y panela artesanal",
    category: "PANADERIA",
    priceCop: 1800,
    stock: 42,
    minStock: 10,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAN-007",
    name: "Croissant de Mantequilla",
    description: "Hojaldre francés crujiente hecho en casa",
    category: "PANADERIA",
    priceCop: 3800,
    stock: 24,
    minStock: 6,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAN-008",
    name: "Buñuelo Calientico",
    description: "Crujiente por fuera y esponjoso por dentro",
    category: "PANADERIA",
    priceCop: 2200,
    stock: 50,
    minStock: 12,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },

  // PASTELERÍA
  {
    sku: "PAS-001",
    name: "Pastel de Pollo Hojaldrado",
    description: "Masa hojaldrada rellena de pollo desmechado criollo",
    category: "PASTELERIA",
    priceCop: 5200,
    stock: 22,
    minStock: 6,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAS-002",
    name: "Empanada Horneada de Carne",
    description: "Carne mechada y papa criolla sazonada",
    category: "PASTELERIA",
    priceCop: 4500,
    stock: 28,
    minStock: 8,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "PAS-003",
    name: "Porción Milhoja de Arequipe",
    description: "Capas crujientes de hojaldre, crema pastelera y arequipe",
    category: "PASTELERIA",
    priceCop: 6500,
    stock: 16,
    minStock: 4,
    unitLabel: "Porción",
    requiresAgeCheck: false,
  },
  {
    sku: "PAS-004",
    name: "Torta Tres Leches",
    description: "Bizcocho húmedo en tres leches con merengue flameado",
    category: "PASTELERIA",
    priceCop: 7200,
    stock: 14,
    minStock: 4,
    unitLabel: "Porción",
    requiresAgeCheck: false,
  },
  {
    sku: "PAS-005",
    name: "Porción Torta de Chocolate",
    description: "Cacao colombiano 60% con cobertura de ganache",
    category: "PASTELERIA",
    priceCop: 6800,
    stock: 15,
    minStock: 4,
    unitLabel: "Porción",
    requiresAgeCheck: false,
  },
  {
    sku: "PAS-006",
    name: "Brazo de Reina",
    description: "Enrollado suave de vainilla con arequipe y coco",
    category: "PASTELERIA",
    priceCop: 4800,
    stock: 18,
    minStock: 5,
    unitLabel: "Porción",
    requiresAgeCheck: false,
  },
  {
    sku: "PAS-007",
    name: "Repollita de Crema",
    description: "Pasta choux rellena de crema chantilly y azúcar glas",
    category: "PASTELERIA",
    priceCop: 3500,
    stock: 20,
    minStock: 5,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },

  // BEBIDAS
  {
    sku: "BEB-001",
    name: "Tinto Campesino",
    description: "Café 100% colombiano colado fresco, con o sin panela",
    category: "BEBIDAS",
    priceCop: 2000,
    stock: 120,
    minStock: 20,
    unitLabel: "Vaso 7 oz",
    requiresAgeCheck: false,
  },
  {
    sku: "BEB-002",
    name: "Perico / Pintadito",
    description: "Café espresso de la casa cortado con leche vaporizada",
    category: "BEBIDAS",
    priceCop: 3200,
    stock: 100,
    minStock: 15,
    unitLabel: "Vaso 9 oz",
    requiresAgeCheck: false,
  },
  {
    sku: "BEB-003",
    name: "Chocolate Santafereño",
    description: "Batido espumoso en leche entera con clavo y canela",
    category: "BEBIDAS",
    priceCop: 4500,
    stock: 60,
    minStock: 10,
    unitLabel: "Taza 10 oz",
    requiresAgeCheck: false,
  },
  {
    sku: "BEB-004",
    name: "Aromática de Frutas",
    description: "Hierbabuena, limoncillo, maracuyá y fresa natural",
    category: "BEBIDAS",
    priceCop: 2800,
    stock: 80,
    minStock: 15,
    unitLabel: "Vaso 9 oz",
    requiresAgeCheck: false,
  },
  {
    sku: "BEB-005",
    name: "Agua de Panela con Queso",
    description: "Caliente con trozos de queso campesino fresco",
    category: "BEBIDAS",
    priceCop: 5000,
    stock: 45,
    minStock: 10,
    unitLabel: "Vaso 10 oz",
    requiresAgeCheck: false,
  },
  {
    sku: "BEB-006",
    name: "Gaseosa Personal 400ml",
    description: "Bien fría de nevera (Colombiana, Manzana o Cola)",
    category: "BEBIDAS",
    priceCop: 3500,
    stock: 48,
    minStock: 12,
    unitLabel: "Botella",
    requiresAgeCheck: false,
  },
  {
    sku: "BEB-007",
    name: "Pony Malta 330ml",
    description: "Bebida de malta fría clásica de tienda",
    category: "BEBIDAS",
    priceCop: 3200,
    stock: 36,
    minStock: 10,
    unitLabel: "Botella",
    requiresAgeCheck: false,
  },
  {
    sku: "BEB-008",
    name: "Jugo Natural en Agua",
    description: "Mora, lulo o mango recién licuado",
    category: "BEBIDAS",
    priceCop: 4800,
    stock: 32,
    minStock: 8,
    unitLabel: "Vaso 12 oz",
    requiresAgeCheck: false,
  },

  // CIGARRERÍA COLOMBIANA
  {
    sku: "CIG-001",
    name: "Cigarrillo Mentolado (Menudeo)",
    description: "Venta controlada exclusiva para mayores de 18 años (+18)",
    category: "CIGARRERIA",
    priceCop: 1200,
    stock: 100,
    minStock: 20,
    unitLabel: "Unidad",
    requiresAgeCheck: true,
  },
  {
    sku: "CIG-002",
    name: "Cajetilla Clásica x10",
    description: "Presentación media cajetilla — requiere cédula (+18)",
    category: "CIGARRERIA",
    priceCop: 7500,
    stock: 25,
    minStock: 5,
    unitLabel: "Cajetilla",
    requiresAgeCheck: true,
  },
  {
    sku: "CIG-003",
    name: "Cajetilla Premium x20",
    description: "Presentación completa — venta solo a mayores (+18)",
    category: "CIGARRERIA",
    priceCop: 13800,
    stock: 20,
    minStock: 5,
    unitLabel: "Cajetilla",
    requiresAgeCheck: true,
  },
  {
    sku: "CIG-004",
    name: "Encendedor Clásico",
    description: "Encendedor recargable de bolsillo",
    category: "CIGARRERIA",
    priceCop: 3000,
    stock: 30,
    minStock: 6,
    unitLabel: "Unidad",
    requiresAgeCheck: false,
  },
  {
    sku: "CIG-005",
    name: "Chicles Menta Fresca (x2)",
    description: "Pastillas refrescantes de mostrador",
    category: "CIGARRERIA",
    priceCop: 800,
    stock: 90,
    minStock: 20,
    unitLabel: "Paquete",
    requiresAgeCheck: false,
  },
  {
    sku: "CIG-006",
    name: "Papas Fritas de Limón",
    description: "Mecato crujiente paquete personal",
    category: "CIGARRERIA",
    priceCop: 2800,
    stock: 40,
    minStock: 10,
    unitLabel: "Paquete",
    requiresAgeCheck: false,
  },
  {
    sku: "CIG-007",
    name: "Chocolatina Jet Clásica",
    description: "Chocolate con leche tradicional colombiano",
    category: "CIGARRERIA",
    priceCop: 1500,
    stock: 75,
    minStock: 15,
    unitLabel: "Barra",
    requiresAgeCheck: false,
  },
  {
    sku: "CIG-008",
    name: "Menta Helada / Dulce Surtido",
    description: "Combo x3 caramelos de mostrador",
    category: "CIGARRERIA",
    priceCop: 600,
    stock: 150,
    minStock: 25,
    unitLabel: "Combo x3",
    requiresAgeCheck: false,
  },
];

async function seed() {
  const db = getDb();

  console.log("Sembrando usuarios iniciales...");
  let adminUserId: number | null = null;
  for (const u of SEED_USERS) {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.username, u.username))
      .limit(1);

    if (existing.length === 0) {
      const [inserted] = await db
        .insert(users)
        .values({
          username: u.username,
          fullName: u.fullName,
          role: u.role,
          passwordHash: hashPassword(u.password),
          isActive: true,
        })
        .returning({ id: users.id });
      if (u.username === "admin") adminUserId = inserted.id;
      console.log(`  + Usuario creado: ${u.username} (${u.role})`);
    } else {
      if (u.username === "admin") adminUserId = existing[0].id;
      console.log(`  = Usuario existente: ${u.username}`);
    }
  }

  console.log("Sembrando catálogo de Panadería, Pastelería, Bebidas y Cigarrería...");
  for (const item of SEED_PRODUCTS) {
    await db
      .insert(products)
      .values(item)
      .onConflictDoNothing({ target: products.sku });
  }
  console.log(`  ✓ ${SEED_PRODUCTS.length} productos verificados.`);

  const openShifts = await db
    .select()
    .from(cashShifts)
    .where(eq(cashShifts.status, "ABIERTA"))
    .limit(1);

  if (openShifts.length === 0 && adminUserId) {
    await db.insert(cashShifts).values({
      openedById: adminUserId,
      status: "ABIERTA",
      openingCashCop: 150000,
      notes: "Base inicial de apertura — Turno de hoy",
    });
    console.log("  ✓ Turno de caja abierto con base inicial de $ 150.000 COP.");
  }

  await closeTxPool();
  console.log("Seed completado con éxito.");
}

seed().catch(async (err) => {
  console.error("Error ejecutando seed:", err);
  await closeTxPool();
  process.exit(1);
});
