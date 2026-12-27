import type { ReactNode } from "react";
import type { Metadata } from "next";
import { SessionNav } from "./components/shared";
import "./globals.css";

export const metadata: Metadata = {
  title: "Catraca — ingressos para bons encontros",
  description: "Descubra eventos perto de você e garanta seu ingresso com a Catraca.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <SessionNav />
        <main className="site-main">{children}</main>
        <footer className="site-footer">
          <div className="footer-inner">
            <span className="footer-brand">catraca<span className="brand-period">.</span></span>
            <span>Feito para encontros que valem a pena.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
