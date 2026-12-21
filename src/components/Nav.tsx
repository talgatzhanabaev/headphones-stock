"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Сводка" },
  { href: "/objects", label: "Объекты" },
  { href: "/receipts", label: "Поступления" },
  { href: "/orders", label: "Заказы" },
  { href: "/query", label: "Запрос" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <header className="topbar">
      <div className="container topbar-in">
        <span className="brand">🎧 Учёт наушников</span>
        <nav>
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} className={active ? "active" : ""}>
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
