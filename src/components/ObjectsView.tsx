"use client";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Modal from "@/components/Modal";
import { api, send } from "@/lib/api";
import { money } from "@/lib/format";
import { RESOURCES, RESOURCE_ORDER, Resource, Row } from "@/lib/resources";

/** Форма «Объекты»: просмотр, добавление, изменение и удаление записей справочника или товаров. */
export default function ObjectsView({ resourceKey }: { resourceKey: string }) {
  const res: Resource = RESOURCES[resourceKey];
  const [rows, setRows] = useState<Row[]>([]);
  const [refs, setRefs] = useState<Record<string, Row[]>>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRows(await api<Row[]>(`/api/${resourceKey}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [resourceKey]);

  useEffect(() => {
    setSearch("");
    load();
    const needed = Array.from(new Set(res.fields.filter((f) => f.ref).map((f) => f.ref!)));
    Promise.all(needed.map(async (k) => [k, await api<Row[]>(`/api/${k}`)] as const))
      .then((pairs) => setRefs(Object.fromEntries(pairs)))
      .catch((e) => setError(e.message));
  }, [resourceKey, load, res]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => res.columns.some((c) => String(r[c.key] ?? "").toLowerCase().includes(q)));
  }, [rows, search, res]);

  function open(row: Row | "new") {
    const v: Record<string, string> = {};
    for (const f of res.fields) v[f.name] = row === "new" ? (f.name === "connection_type" ? f.options![1] : "") : String(row[f.name] ?? "");
    setValues(v);
    setFormError("");
    setEditing(row);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      if (editing === "new") await send(`/api/${resourceKey}`, "POST", values);
      else await send(`/api/${resourceKey}/${(editing as Row)[res.pk]}`, "PUT", values);
      setEditing(null);
      await load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: Row) {
    if (!confirm(`Удалить ${res.single}: «${res.optionLabel(row)}»?`)) return;
    try {
      await send(`/api/${resourceKey}/${row[res.pk]}`, "DELETE");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <div className="tabs">
        {RESOURCE_ORDER.map((k) => (
          <Link key={k} href={`/objects/${k}`} className={k === resourceKey ? "active" : ""}>{RESOURCES[k].title}</Link>
        ))}
      </div>

      <div className="toolbar">
        <h1>{res.title}</h1>
        <input className="search" placeholder="Поиск…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn primary" onClick={() => open("new")}>+ Добавить</button>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              {res.columns.map((c) => <th key={c.key} className={c.align === "right" ? "num" : ""}>{c.label}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={res.columns.length + 1} className="muted">Загрузка…</td></tr>}
            {!loading && shown.length === 0 && <tr><td colSpan={res.columns.length + 1} className="muted">Записей нет</td></tr>}
            {shown.map((r) => (
              <tr key={r[res.pk]}>
                {res.columns.map((c) => (
                  <td key={c.key} className={c.align === "right" ? "num nowrap" : ""}>
                    {c.format === "money" ? money(r[c.key]) : r[c.key] ?? "—"}
                  </td>
                ))}
                <td className="actions">
                  <button className="btn small" onClick={() => open(r)}>Изменить</button>
                  <button className="btn small danger" onClick={() => remove(r)}>Удалить</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small-text">Всего записей: {rows.length}</p>

      {editing && (
        <Modal title={editing === "new" ? `Новый: ${res.single}` : `Изменение: ${res.single}`} onClose={() => setEditing(null)}>
          <form onSubmit={submit} className="form">
            {res.fields.map((f) => (
              <label key={f.name}>
                <span>{f.label}{f.required && " *"}</span>
                {f.type === "textarea" ? (
                  <textarea rows={3} maxLength={f.max} value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
                ) : f.type === "select" ? (
                  <select required={f.required} value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
                    <option value="">— выберите —</option>
                    {f.ref
                      ? (refs[f.ref] ?? []).map((o) => (
                          <option key={o[RESOURCES[f.ref!].pk]} value={o[RESOURCES[f.ref!].pk]}>{RESOURCES[f.ref!].optionLabel(o)}</option>
                        ))
                      : f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    type={f.type} required={f.required} maxLength={f.max} min={f.min} step={f.step}
                    value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                  />
                )}
              </label>
            ))}
            {formError && <div className="alert error">{formError}</div>}
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Отмена</button>
              <button type="submit" className="btn primary" disabled={saving}>{saving ? "Сохранение…" : "Сохранить"}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
