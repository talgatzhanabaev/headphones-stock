import { query } from "@/lib/db";
import { HttpError, fail, ok, toDate, toInt } from "@/lib/http";

export const dynamic = "force-dynamic";

// GET /api/movements?product_id=&from=&to= — движение товара с нарастающим остатком
export async function GET(req: Request) {
  try {
    const u = new URL(req.url).searchParams;
    if (!u.get("product_id")) throw new HttpError(400, "Выберите товар");
    const pid = toInt(u.get("product_id"), "Товар");
    const from = u.get("from") ? toDate(u.get("from"), "Дата с") : null;
    const to = u.get("to") ? toDate(u.get("to"), "Дата по") : null;
    const rows = await query(
      `SELECT * FROM (
         SELECT op_date, op_type, doc_label, counterparty, delta, price,
                (SUM(delta) OVER (ORDER BY op_date, kind, doc_id
                                  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW))::INT AS balance,
                kind, doc_id
           FROM v_product_movements WHERE product_id = $1
       ) t
       WHERE ($2::date IS NULL OR op_date >= $2::date)
         AND ($3::date IS NULL OR op_date <= $3::date)
       ORDER BY op_date, kind, doc_id`,
      [pid, from, to],
    );
    return ok(rows);
  } catch (e) {
    return fail(e);
  }
}
