import { query } from "@/lib/db";
import { HttpError, fail, ok, parseId, readJson } from "@/lib/http";
import { ORDER_STATUSES } from "@/lib/resources";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// GET /api/orders/{id} — заказ с позициями
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    const head = await query(
      `SELECT o.order_id, o.order_date, o.status,
              cl.last_name || ' ' || cl.first_name AS client_name,
              e.last_name  || ' ' || e.first_name  AS employee_name,
              o.city || ', ' || o.street || ', д. ' || o.house || COALESCE(', кв. ' || o.apartment, '') AS address
         FROM orders o
         JOIN clients cl  ON cl.client_id = o.client_id
         JOIN employees e ON e.employee_id = o.employee_id
        WHERE o.order_id = $1`, [id]);
    if (!head.length) throw new HttpError(404, "Заказ не найден");
    const items = await query(
      `SELECT oi.product_id, m.name || ' ' || p.model AS product_name,
              oi.quantity, oi.sale_price, oi.quantity * oi.sale_price AS amount
         FROM order_items oi
         JOIN products p      ON p.product_id = oi.product_id
         JOIN manufacturers m ON m.manufacturer_id = p.manufacturer_id
        WHERE oi.order_id = $1 ORDER BY m.name, p.model`, [id]);
    return ok({ ...head[0], items });
  } catch (e) {
    return fail(e);
  }
}

// PATCH /api/orders/{id} — смена статуса: Новый → Отгружен / Отменён
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    const { status } = await readJson(req);
    if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, "Недопустимый статус заказа");
    const rows = await query(`UPDATE orders SET status = $1 WHERE order_id = $2 RETURNING order_id, status`, [status, id]);
    if (!rows.length) throw new HttpError(404, "Заказ не найден");
    return ok(rows[0]);
  } catch (e) {
    return fail(e);
  }
}

// DELETE /api/orders/{id}
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const rows = await query(`DELETE FROM orders WHERE order_id = $1 RETURNING order_id`, [parseId((await params).id)]);
    if (!rows.length) throw new HttpError(404, "Заказ не найден");
    return ok({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
