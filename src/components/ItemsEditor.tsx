"use client";
import { money } from "@/lib/format";

export interface ItemRow { product_id: string; quantity: string; price: string }
export interface ProductOption { id: number; label: string; price?: number; stock?: number }

interface Props {
  items: ItemRow[];
  options: ProductOption[];
  priceLabel: string;
  onChange: (items: ItemRow[]) => void;
  /** подставлять цену товара при выборе и предупреждать о нехватке остатка (форма заказа) */
  forSale?: boolean;
}

/** Редактор позиций документа: товар, количество, цена. */
export default function ItemsEditor({ items, options, priceLabel, onChange, forSale }: Props) {
  const set = (i: number, patch: Partial<ItemRow>) => onChange(items.map((it, k) => (k === i ? { ...it, ...patch } : it)));
  const byId = (id: string) => options.find((o) => String(o.id) === id);
  const total = items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.price) || 0), 0);

  return (
    <div className="items">
      <table className="grid">
        <thead>
          <tr><th>Товар</th><th className="num">Кол-во</th><th className="num">{priceLabel}</th><th className="num">Сумма</th><th /></tr>
        </thead>
        <tbody>
          {items.map((it, i) => {
            const opt = byId(it.product_id);
            const over = forSale && opt?.stock !== undefined && Number(it.quantity) > opt.stock;
            return (
              <tr key={i}>
                <td>
                  <select
                    value={it.product_id}
                    onChange={(e) => {
                      const o = byId(e.target.value);
                      set(i, { product_id: e.target.value, price: forSale && o?.price !== undefined ? String(o.price) : it.price });
                    }}
                  >
                    <option value="">— выберите товар —</option>
                    {options.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}{forSale && o.stock !== undefined ? ` (остаток ${o.stock})` : ""}
                      </option>
                    ))}
                  </select>
                  {over && <div className="stock-warn">Недостаточно товара: доступно {opt?.stock}</div>}
                </td>
                <td className="num"><input type="number" min={1} step={1} value={it.quantity} onChange={(e) => set(i, { quantity: e.target.value })} /></td>
                <td className="num"><input type="number" min={0} step="0.01" value={it.price} onChange={(e) => set(i, { price: e.target.value })} /></td>
                <td className="num nowrap">{money((Number(it.quantity) || 0) * (Number(it.price) || 0))}</td>
                <td>
                  <button type="button" className="icon" title="Убрать позицию" onClick={() => onChange(items.filter((_, k) => k !== i))} disabled={items.length === 1}>×</button>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr><td colSpan={3} className="num"><b>Итого</b></td><td className="num nowrap"><b>{money(total)}</b></td><td /></tr>
        </tfoot>
      </table>
      <button type="button" className="btn ghost" onClick={() => onChange([...items, { product_id: "", quantity: "1", price: "" }])}>
        + Добавить позицию
      </button>
    </div>
  );
}
