import { query, tx } from "@/lib/db";
import { HttpError, fail, ok, readJson, toDate, toInt, toMoney, toText } from "@/lib/http";

export const dynamic = "force-dynamic";

// GET /api/receipts — список поступлений с суммами
export async function GET() {
  try {
    return ok(
      await query(`
        SELECT r.receipt_id, r.receipt_date, r.invoice_number,
               s.name AS supplier_name,
               e.last_name || ' ' || e.first_name AS employee_name,
               COUNT(ri.product_id)::INT AS items_count,
               COALESCE(SUM(ri.quantity * ri.purchase_price), 0) AS total
          FROM receipts r
          JOIN suppliers s ON s.supplier_id = r.supplier_id
          JOIN employees e ON e.employee_id = r.employee_id
          LEFT JOIN receipt_items ri ON ri.receipt_id = r.receipt_id
         GROUP BY r.receipt_id, s.name, e.last_name, e.first_name
         ORDER BY r.receipt_date DESC, r.receipt_id DESC`),
    );
  } catch (e) {
    return fail(e);
  }
}

// POST /api/receipts — оформление поступления (шапка + позиции в одной транзакции)
export async function POST(req: Request) {
  try {
    const b = await readJson(req);
    const supplier = toInt(b.supplier_id, "Поставщик");
    const employee = toInt(b.employee_id, "Сотрудник");
    const date = toDate(b.receipt_date, "Дата поступления");
    const invoice = toText(b.invoice_number, "Номер накладной", true, 50)!;
    if (!Array.isArray(b.items) || b.items.length === 0)
      throw new HttpError(400, "Добавьте хотя бы одну позицию");
    const items = b.items.map((it: any) => ({
      product_id: toInt(it.product_id, "Товар"),
      quantity: toInt(it.quantity, "Количество"),
      price: toMoney(it.purchase_price, "Закупочная цена"),
    }));
    if (new Set(items.map((i: any) => i.product_id)).size !== items.length)
      throw new HttpError(400, "Один товар указан в поступлении несколько раз");

    const id = await tx(async (c) => {
      const h = await c.query(
        `INSERT INTO receipts (supplier_id, employee_id, receipt_date, invoice_number)
         VALUES ($1,$2,$3,$4) RETURNING receipt_id`,
        [supplier, employee, date, invoice],
      );
      const rid = h.rows[0].receipt_id;
      for (const it of items) {
        await c.query(
          `INSERT INTO receipt_items (receipt_id, product_id, quantity, purchase_price) VALUES ($1,$2,$3,$4)`,
          [rid, it.product_id, it.quantity, it.price],
        );
      }
      return rid;
    });
    return ok({ receipt_id: id }, 201);
  } catch (e) {
    return fail(e);
  }
}
