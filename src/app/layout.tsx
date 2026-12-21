import type { Metadata } from "next";
import type { ReactNode } from "react";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Учёт продукции — интернет-магазин наушников",
  description: "Форма учёта продукции для онлайн-магазина наушников",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <Nav />
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
