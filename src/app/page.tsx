"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";

interface Summary {
  products: number; units: number; stock_value: number;
  receipts: number; orders_new: number; orders_shipped: number;
  low: { product_id: number; manufacturer_name: string; model: string; stock: number }[];
}

export default function Home() {
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Summary>("/api/summary").then(setS).catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <h1>Сводка по складу</h1>
      {error && <div className="alert error">{error}</div>}
      {!s && !error && <p className="muted">Загрузка…</p>}
      {s && (
        <>
          <div className="cards">
            <div className="card"><span>Товаров в каталоге</span><b>{s.products}</b></div>
            <div className="card"><span>Единиц на складе</span><b>{s.units}</b></div>
            <div className="card"><span>Стоимость остатков</span><b>{money(s.stock_value)}</b></div>
            <div className="card"><span>Поступлений</span><b>{s.receipts}</b></div>
            <div className="card"><span>Новых заказов</span><b>{s.orders_new}</b></div>
            <div className="card"><span>Отгружено заказов</span><b>{s.orders_shipped}</b></div>
          </div>

          <h2>Заканчивается на складе (≤ 5 шт.)</h2>
          {s.low.length === 0 ? (
            <p className="muted">Все товары в достаточном количестве.</p>
          ) : (
            <div className="table-wrap">
              <table className="grid">
                <thead><tr><th>Товар</th><th className="num">Остаток</th></tr></thead>
                <tbody>
                  {s.low.map((r) => (
                    <tr key={r.product_id}>
                      <td>{r.manufacturer_name} {r.model}</td>
                      <td className="num"><span className={`badge ${r.stock === 0 ? "bad" : "warn"}`}>{r.stock}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted">
            Пополнить склад: <Link href="/receipts">оформить поступление</Link>.
          </p>
        </>
      )}
    </>
  );
}
