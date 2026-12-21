import { query, tx } from "@/lib/db";
import { HttpError, fail, ok, readJson, toDate, toInt, toMoney, toText } from "@/lib/http";

export const dynamic = "force-dynamic";

// GET /api/orders — список заказов с суммами
export async function GET() {
  try {
    return ok(
      await query(`
        SELECT o.order_id, o.order_date, o.status,
               cl.last_name || ' ' || cl.first_name AS client_name,
               e.last_name  || ' ' || e.first_name  AS employee_name,
               o.city || ', ' || o.street || ', д. ' || o.house ||
                 COALESCE(', кв. ' || o.apartment, '') AS address,
               COUNT(oi.product_id)::INT AS items_count,
               COALESCE(SUM(oi.quantity * oi.sale_price), 0) AS total
          FROM orders o
          JOIN clients cl   ON cl.client_id = o.client_id
          JOIN employees e  ON e.employee_id = o.employee_id
          LEFT JOIN order_items oi ON oi.order_id = o.order_id
         GROUP BY o.order_id, cl.last_name, cl.first_name, e.last_name, e.first_name
         ORDER BY o.order_date DESC, o.order_id DESC`),
    );
  } catch (e) {
    return fail(e);
  }
}

// POST /api/orders — регистрация заказа. Остаток проверяет триггер БД.
export async function POST(req: Request) {
  try {
    const b = await readJson(req);
    const client = toInt(b.client_id, "Клиент");
    const employee = toInt(b.employee_id, "Сотрудник");
    const date = toDate(b.order_date, "Дата заказа");
    const city = toText(b.city, "Город", true, 100)!;
    const street = toText(b.street, "Улица", true, 100)!;
    const house = toText(b.house, "Дом", true, 20)!;
    const apartment = toText(b.apartment, "Квартира", false, 20);
    if (!Array.isArray(b.items) || b.items.length === 0)
      throw new HttpError(400, "Добавьте хотя бы одну позицию");
    const items = b.items.map((it: any) => ({
      product_id: toInt(it.product_id, "Товар"),
      quantity: toInt(it.quantity, "Количество"),
      price: toMoney(it.sale_price, "Цена продажи"),
    }));
    if (new Set(items.map((i: any) => i.product_id)).size !== items.length)
      throw new HttpError(400, "Один товар указан в заказе несколько раз");

    const id = await tx(async (c) => {
      const h = await c.query(
        `INSERT INTO orders (client_id, employee_id, order_date, status, city, street, house, apartment)
         VALUES ($1,$2,$3,'Новый',$4,$5,$6,$7) RETURNING order_id`,
        [client, employee, date, city, street, house, apartment],
      );
      const oid = h.rows[0].order_id;
      for (const it of items) {
        await c.query(
          `INSERT INTO order_items (order_id, product_id, quantity, sale_price) VALUES ($1,$2,$3,$4)`,
          [oid, it.product_id, it.quantity, it.price],
        );
      }
      return oid;
    });
    return ok({ order_id: id }, 201);
  } catch (e) {
    return fail(e);
  }
}
