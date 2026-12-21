import { query } from "@/lib/db";
import { HttpError, fail, ok, parseId } from "@/lib/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// GET /api/receipts/{id} — поступление с позициями
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    const head = await query(
      `SELECT r.receipt_id, r.receipt_date, r.invoice_number, s.name AS supplier_name,
              e.last_name || ' ' || e.first_name AS employee_name
         FROM receipts r
         JOIN suppliers s ON s.supplier_id = r.supplier_id
         JOIN employees e ON e.employee_id = r.employee_id
        WHERE r.receipt_id = $1`, [id]);
    if (!head.length) throw new HttpError(404, "Поступление не найдено");
    const items = await query(
      `SELECT ri.product_id, m.name || ' ' || p.model AS product_name,
              ri.quantity, ri.purchase_price, ri.quantity * ri.purchase_price AS amount
         FROM receipt_items ri
         JOIN products p      ON p.product_id = ri.product_id
         JOIN manufacturers m ON m.manufacturer_id = p.manufacturer_id
        WHERE ri.receipt_id = $1 ORDER BY m.name, p.model`, [id]);
    return ok({ ...head[0], items });
  } catch (e) {
    return fail(e);
  }
}

// DELETE /api/receipts/{id} — удаление (триггер не даст сделать остаток отрицательным)
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const rows = await query(`DELETE FROM receipts WHERE receipt_id = $1 RETURNING receipt_id`, [parseId((await params).id)]);
    if (!rows.length) throw new HttpError(404, "Поступление не найдено");
    return ok({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
