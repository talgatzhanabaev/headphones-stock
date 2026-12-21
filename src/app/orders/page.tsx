"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import ItemsEditor, { ItemRow, ProductOption } from "@/components/ItemsEditor";
import Modal from "@/components/Modal";
import { api, send } from "@/lib/api";
import { fmtDate, money, today } from "@/lib/format";
import { ORDER_STATUSES, RESOURCES, Row } from "@/lib/resources";

const emptyItems = (): ItemRow[] => [{ product_id: "", quantity: "1", price: "" }];

export default function OrdersPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [clients, setClients] = useState<Row[]>([]);
  const [employees, setEmployees] = useState<Row[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null);

  const [clientId, setClientId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(today());
  const [city, setCity] = useState("Тюмень");
  const [street, setStreet] = useState("");
  const [house, setHouse] = useState("");
  const [apartment, setApartment] = useState("");
  const [items, setItems] = useState<ItemRow[]>(emptyItems());
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await api<Row[]>("/api/orders"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    const s = await api<Row[]>("/api/stock");
    setProducts(s.map((x) => ({ id: x.product_id, label: `${x.manufacturer_name} ${x.model}`, price: x.price, stock: x.stock })));
  }, []);

  useEffect(() => {
    load();
    Promise.all([api<Row[]>("/api/clients"), api<Row[]>("/api/employees"), loadProducts()])
      .then(([c, e]) => { setClients(c); setEmployees(e); })
      .catch((e) => setError(e.message));
  }, [load, loadProducts]);

  async function openForm() {
    setClientId(""); setEmployeeId(""); setDate(today()); setStreet(""); setHouse(""); setApartment("");
    setItems(emptyItems()); setFormError("");
    try { await loadProducts(); } catch (e) { setError((e as Error).message); }
    setCreating(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      await send("/api/orders", "POST", {
        client_id: clientId, employee_id: employeeId, order_date: date, city, street, house, apartment,
        items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, sale_price: i.price })),
      });
      setCreating(false);
      await load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(r: Row, status: string) {
    try {
      await send(`/api/orders/${r.order_id}`, "PATCH", { status });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
    await load();
  }

  async function show(id: number) {
    try {
      setDetail(await api<Row>(`/api/orders/${id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(r: Row) {
    if (!confirm(`Удалить заказ № ${r.order_id}?`)) return;
    try {
      await send(`/api/orders/${r.order_id}`, "DELETE");
      setError("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="toolbar">
        <h1>Заказы клиентов</h1>
        <button className="btn primary" onClick={openForm}>+ Новый заказ</button>
      </div>
      <p className="muted small-text">Товар резервируется при регистрации заказа. Отменённые заказы в остатках не учитываются.</p>
      {error && <div className="alert error">{error}</div>}

      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr><th>№</th><th>Дата</th><th>Клиент</th><th>Адрес доставки</th><th>Оформил</th><th className="num">Сумма</th><th>Статус</th><th /></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="muted">Заказов нет</td></tr>}
            {rows.map((r) => (
              <tr key={r.order_id}>
                <td>{r.order_id}</td>
                <td>{fmtDate(r.order_date)}</td>
                <td>{r.client_name}</td>
                <td>{r.address}</td>
                <td>{r.employee_name}</td>
                <td className="num nowrap">{money(r.total)}</td>
                <td>
                  <select className={`status s-${r.status}`} value={r.status} onChange={(e) => changeStatus(r, e.target.value)}>
                    {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="actions">
                  <button className="btn small" onClick={() => show(r.order_id)}>Состав</button>
                  <button className="btn small danger" onClick={() => remove(r)}>Удалить</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {creating && (
        <Modal title="Новый заказ" onClose={() => setCreating(false)} wide>
          <form onSubmit={submit} className="form">
            <div className="row2">
              <label><span>Клиент *</span>
                <select required value={clientId} onChange={(e) => setClientId(e.target.value)}>
                  <option value="">— выберите —</option>
                  {clients.map((c) => <option key={c.client_id} value={c.client_id}>{RESOURCES.clients.optionLabel(c)}</option>)}
                </select>
              </label>
              <label><span>Оформил сотрудник *</span>
                <select required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  <option value="">— выберите —</option>
                  {employees.map((c) => <option key={c.employee_id} value={c.employee_id}>{RESOURCES.employees.optionLabel(c)} ({c.job_title})</option>)}
                </select>
              </label>
              <label><span>Дата заказа *</span><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <label><span>Город *</span><input required maxLength={100} value={city} onChange={(e) => setCity(e.target.value)} /></label>
              <label><span>Улица *</span><input required maxLength={100} value={street} onChange={(e) => setStreet(e.target.value)} /></label>
              <div className="row2 inner">
                <label><span>Дом *</span><input required maxLength={20} value={house} onChange={(e) => setHouse(e.target.value)} /></label>
                <label><span>Квартира</span><input maxLength={20} value={apartment} onChange={(e) => setApartment(e.target.value)} /></label>
              </div>
            </div>
            <ItemsEditor items={items} options={products} priceLabel="Цена продажи" onChange={setItems} forSale />
            {formError && <div className="alert error">{formError}</div>}
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setCreating(false)}>Отмена</button>
              <button type="submit" className="btn primary" disabled={saving}>{saving ? "Сохранение…" : "Зарегистрировать заказ"}</button>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={`Заказ № ${detail.order_id} · ${detail.status}`} onClose={() => setDetail(null)} wide>
          <p className="muted">{fmtDate(detail.order_date)} · {detail.client_name} · {detail.address}</p>
          <table className="grid">
            <thead><tr><th>Товар</th><th className="num">Кол-во</th><th className="num">Цена</th><th className="num">Сумма</th></tr></thead>
            <tbody>
              {detail.items.map((i: Row) => (
                <tr key={i.product_id}>
                  <td>{i.product_name}</td><td className="num">{i.quantity}</td>
                  <td className="num nowrap">{money(i.sale_price)}</td><td className="num nowrap">{money(i.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </>
  );
}
