import { query } from "@/lib/db";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

// GET /api/summary — показатели для главной страницы
export async function GET() {
  try {
    const [totals] = await query(`
      SELECT COUNT(*)::INT AS products,
             COALESCE(SUM(stock), 0)::INT AS units,
             COALESCE(SUM(stock * price), 0) AS stock_value
        FROM v_product_stock`);
    const [docs] = await query(`
      SELECT (SELECT COUNT(*) FROM receipts)::INT AS receipts,
             (SELECT COUNT(*) FROM orders WHERE status = 'Новый')::INT AS orders_new,
             (SELECT COUNT(*) FROM orders WHERE status = 'Отгружен')::INT AS orders_shipped`);
    const low = await query(`
      SELECT product_id, manufacturer_name, model, stock
        FROM v_product_stock WHERE stock <= 5 ORDER BY stock, model LIMIT 8`);
    return ok({ ...totals, ...docs, low });
  } catch (e) {
    return fail(e);
  }
}
