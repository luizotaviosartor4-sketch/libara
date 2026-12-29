import type { Metadata, Viewport } from "next";
import { Inter, Poppins } from "next/font/google";
import { ServiceWorker } from "@/components/layout/service-worker";
import { TouchFeel } from "@/components/layout/touch-feel";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const poppins = Poppins({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-poppins", display: "swap" });

export const metadata: Metadata = {
  title: { default: "LIBARA — Distribuidora B2B", template: "%s · LIBARA" },
  description:
    "Distribuidora B2B que conecta fornecedores, lojistas e revendedores de diferentes segmentos.",
  applicationName: "LIBARA OS",
  appleWebApp: { capable: true, title: "LIBARA OS", statusBarStyle: "black" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#0a0a0a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${poppins.variable}`}>
      <body className="min-h-dvh font-sans">
        {children}
        <ServiceWorker />
        <TouchFeel />
      </body>
    </html>
  );
}
