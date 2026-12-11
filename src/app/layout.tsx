import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Renata Supermercados — Trabalhe Conosco",
    template: "%s · Renata Supermercados",
  },
  description: "Vagas e processos seletivos do Renata Supermercados.",
};

export const viewport: Viewport = {
  themeColor: "#003399",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
