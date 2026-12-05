import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "LIBARA — Distribuidora B2B de tecnologia", template: "%s · LIBARA" },
  description:
    "Fones, carregadores, cabos, caixas de som e acessórios com preços de distribuidora para lojistas e revendedores.",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#0e1a35" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
