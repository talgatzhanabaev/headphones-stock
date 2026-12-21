"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import ItemsEditor, { ItemRow, ProductOption } from "@/components/ItemsEditor";
import Modal from "@/components/Modal";
import { api, send } from "@/lib/api";
import { fmtDate, money, today } from "@/lib/format";
import { RESOURCES, Row } from "@/lib/resources";

const emptyItems = (): ItemRow[] => [{ product_id: "", quantity: "1", price: "" }];

export default function ReceiptsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [suppliers, setSuppliers] = useState<Row[]>([]);
  const [employees, setEmployees] = useState<Row[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null);

  const [supplierId, setSupplierId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(today());
  const [invoice, setInvoice] = useState("");
  const [items, setItems] = useState<ItemRow[]>(emptyItems());
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await api<Row[]>("/api/receipts"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    Promise.all([api<Row[]>("/api/suppliers"), api<Row[]>("/api/employees"), api<Row[]>("/api/products")])
      .then(([s, e, p]) => {
        setSuppliers(s);
        setEmployees(e);
        setProducts(p.map((x) => ({ id: x.product_id, label: RESOURCES.products.optionLabel(x) })));
      })
      .catch((e) => setError(e.message));
  }, [load]);

  function openForm() {
    setSupplierId(""); setEmployeeId(""); setDate(today()); setInvoice(""); setItems(emptyItems()); setFormError("");
    setCreating(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      await send("/api/receipts", "POST", {
        supplier_id: supplierId, employee_id: employeeId, receipt_date: date, invoice_number: invoice,
        items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, purchase_price: i.price })),
      });
      setCreating(false);
      await load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function show(id: number) {
    try {
      setDetail(await api<Row>(`/api/receipts/${id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(r: Row) {
    if (!confirm(`Удалить поступление по накладной ${r.invoice_number}? Остатки товаров уменьшатся.`)) return;
    try {
      await send(`/api/receipts/${r.receipt_id}`, "DELETE");
      setError("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="toolbar">
        <h1>Поступления товара</h1>
        <button className="btn primary" onClick={openForm}>+ Новое поступление</button>
      </div>
      {error && <div className="alert error">{error}</div>}

      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr><th>№</th><th>Дата</th><th>Накладная</th><th>Поставщик</th><th>Принял</th><th className="num">Позиций</th><th className="num">Сумма</th><th /></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="muted">Поступлений нет</td></tr>}
            {rows.map((r) => (
              <tr key={r.receipt_id}>
                <td>{r.receipt_id}</td>
                <td>{fmtDate(r.receipt_date)}</td>
                <td>{r.invoice_number}</td>
                <td>{r.supplier_name}</td>
                <td>{r.employee_name}</td>
                <td className="num">{r.items_count}</td>
                <td className="num nowrap">{money(r.total)}</td>
                <td className="actions">
                  <button className="btn small" onClick={() => show(r.receipt_id)}>Состав</button>
                  <button className="btn small danger" onClick={() => remove(r)}>Удалить</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {creating && (
        <Modal title="Новое поступление" onClose={() => setCreating(false)} wide>
          <form onSubmit={submit} className="form">
            <div className="row2">
              <label><span>Поставщик *</span>
                <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">— выберите —</option>
                  {suppliers.map((s) => <option key={s.supplier_id} value={s.supplier_id}>{s.name}</option>)}
                </select>
              </label>
              <label><span>Принял сотрудник *</span>
                <select required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  <option value="">— выберите —</option>
                  {employees.map((s) => <option key={s.employee_id} value={s.employee_id}>{RESOURCES.employees.optionLabel(s)} ({s.job_title})</option>)}
                </select>
              </label>
              <label><span>Дата поступления *</span><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <label><span>Номер накладной *</span><input required maxLength={50} value={invoice} onChange={(e) => setInvoice(e.target.value)} /></label>
            </div>
            <ItemsEditor items={items} options={products} priceLabel="Закупочная цена" onChange={setItems} />
            {formError && <div className="alert error">{formError}</div>}
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setCreating(false)}>Отмена</button>
              <button type="submit" className="btn primary" disabled={saving}>{saving ? "Сохранение…" : "Оформить поступление"}</button>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={`Поступление № ${detail.receipt_id} · накладная ${detail.invoice_number}`} onClose={() => setDetail(null)} wide>
          <p className="muted">{fmtDate(detail.receipt_date)} · {detail.supplier_name} · принял: {detail.employee_name}</p>
          <table className="grid">
            <thead><tr><th>Товар</th><th className="num">Кол-во</th><th className="num">Цена</th><th className="num">Сумма</th></tr></thead>
            <tbody>
              {detail.items.map((i: Row) => (
                <tr key={i.product_id}>
                  <td>{i.product_name}</td><td className="num">{i.quantity}</td>
                  <td className="num nowrap">{money(i.purchase_price)}</td><td className="num nowrap">{money(i.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </>
  );
}
