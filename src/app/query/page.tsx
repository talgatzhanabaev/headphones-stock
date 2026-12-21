"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { fmtDate, money } from "@/lib/format";
import { Row } from "@/lib/resources";

/** Форма «Запрос»: остатки товаров и движение товара за период. */
export default function QueryPage() {
  const [tab, setTab] = useState<"stock" | "moves">("stock");
  return (
    <>
      <div className="tabs">
        <button className={tab === "stock" ? "active" : ""} onClick={() => setTab("stock")}>Остатки товаров</button>
        <button className={tab === "moves" ? "active" : ""} onClick={() => setTab("moves")}>Движение товара</button>
      </div>
      {tab === "stock" ? <StockQuery /> : <MovementsQuery />}
    </>
  );
}

function StockQuery() {
  const [cats, setCats] = useState<Row[]>([]);
  const [mans, setMans] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [man, setMan] = useState("");
  const [max, setMax] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");

  const run = useCallback(async () => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (cat) p.set("category_id", cat);
    if (man) p.set("manufacturer_id", man);
    if (max !== "") p.set("max", max);
    try {
      setRows(await api<Row[]>(`/api/stock?${p}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [q, cat, man, max]);

  useEffect(() => {
    Promise.all([api<Row[]>("/api/categories"), api<Row[]>("/api/manufacturers")])
      .then(([c, m]) => { setCats(c); setMans(m); })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => { run(); }, [run]);

  const units = rows.reduce((s, r) => s + r.stock, 0);
  const value = rows.reduce((s, r) => s + r.stock * r.price, 0);

  return (
    <>
      <h1>Остатки товаров</h1>
      <div className="filters">
        <label><span>Поиск</span><input placeholder="Модель или производитель" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label><span>Категория</span>
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Все</option>
            {cats.map((c) => <option key={c.category_id} value={c.category_id}>{c.name}</option>)}
          </select>
        </label>
        <label><span>Производитель</span>
          <select value={man} onChange={(e) => setMan(e.target.value)}>
            <option value="">Все</option>
            {mans.map((c) => <option key={c.manufacturer_id} value={c.manufacturer_id}>{c.name}</option>)}
          </select>
        </label>
        <label><span>Остаток не более</span><input type="number" min={0} value={max} onChange={(e) => setMax(e.target.value)} /></label>
        <button className="btn" onClick={() => { setQ(""); setCat(""); setMan(""); setMax(""); }}>Сбросить</button>
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr><th>Товар</th><th>Категория</th><th className="num">Поступило</th><th className="num">В заказах</th><th className="num">Остаток</th><th className="num">Цена</th><th className="num">Стоимость остатка</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="muted">Ничего не найдено</td></tr>}
            {rows.map((r) => (
              <tr key={r.product_id}>
                <td>{r.manufacturer_name} {r.model}</td>
                <td>{r.category_name}</td>
                <td className="num">{r.received}</td>
                <td className="num">{r.ordered}</td>
                <td className="num"><span className={`badge ${r.stock === 0 ? "bad" : r.stock <= 5 ? "warn" : "good"}`}>{r.stock}</span></td>
                <td className="num nowrap">{money(r.price)}</td>
                <td className="num nowrap">{money(r.stock * r.price)}</td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot><tr><td colSpan={4}><b>Итого</b></td><td className="num"><b>{units}</b></td><td /><td className="num nowrap"><b>{money(value)}</b></td></tr></tfoot>
          )}
        </table>
      </div>
    </>
  );
}

function MovementsQuery() {
  const [products, setProducts] = useState<Row[]>([]);
  const [pid, setPid] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Row[]>("/api/stock").then(setProducts).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!pid) { setRows(null); return; }
    const p = new URLSearchParams({ product_id: pid });
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    api<Row[]>(`/api/movements?${p}`).then((r) => { setRows(r); setError(""); }).catch((e) => setError(e.message));
  }, [pid, from, to]);

  const received = (rows ?? []).filter((r) => r.delta > 0).reduce((s, r) => s + r.delta, 0);
  const shipped = (rows ?? []).filter((r) => r.delta < 0).reduce((s, r) => s - r.delta, 0);

  return (
    <>
      <h1>Движение товара</h1>
      <div className="filters">
        <label className="wide-field"><span>Товар</span>
          <select value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">— выберите товар —</option>
            {products.map((p) => <option key={p.product_id} value={p.product_id}>{p.manufacturer_name} {p.model} (остаток {p.stock})</option>)}
          </select>
        </label>
        <label><span>Дата с</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label><span>Дата по</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {error && <div className="alert error">{error}</div>}
      {rows === null ? (
        <p className="muted">Выберите товар, чтобы увидеть историю поступлений и отгрузок.</p>
      ) : (
        <div className="table-wrap">
          <table className="grid">
            <thead><tr><th>Дата</th><th>Операция</th><th>Документ</th><th>Контрагент</th><th className="num">Количество</th><th className="num">Цена</th><th className="num">Остаток после</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={7} className="muted">Операций за период нет</td></tr>}
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{fmtDate(r.op_date)}</td>
                  <td><span className={`badge ${r.delta > 0 ? "good" : "warn"}`}>{r.op_type}</span></td>
                  <td>{r.doc_label}</td>
                  <td>{r.counterparty}</td>
                  <td className="num">{r.delta > 0 ? `+${r.delta}` : r.delta}</td>
                  <td className="num nowrap">{money(r.price)}</td>
                  <td className="num"><b>{r.balance}</b></td>
                </tr>
              ))}
            </tbody>
            {rows.length > 0 && (
              <tfoot><tr><td colSpan={4}><b>За период</b></td><td className="num"><b>+{received} / −{shipped}</b></td><td colSpan={2} /></tr></tfoot>
            )}
          </table>
        </div>
      )}
    </>
  );
}
