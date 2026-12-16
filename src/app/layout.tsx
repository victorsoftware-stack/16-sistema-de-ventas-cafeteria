import type { Metadata, Viewport } from "next";
import { Bungee, Fraunces, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const bungee = Bungee({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bungee",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-fraunces",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "La Esquina del Tinto | Panadería, Pastelería y Cigarrería POS",
  description:
    "Sistema POS de ventas para cafetería, panadería, pastelería y cigarrería de barrio colombiana. Control de inventario, arqueo de caja y seguridad OWASP Top 10.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#B92B27",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es-CO"
      className={`${bungee.variable} ${fraunces.variable} ${jakarta.variable} ${jetbrains.variable}`}
    >
      <body className="fondo-panaderia min-h-screen text-[#24140D] antialiased">
        {children}
      </body>
    </html>
  );
}
