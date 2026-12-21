import { query } from "@/lib/db";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

// GET /api/stock?q=&category_id=&manufacturer_id=&max= — остатки товаров (запрос «Остатки»)
export async function GET(req: Request) {
  try {
    const u = new URL(req.url).searchParams;
    const where: string[] = [];
    const params: unknown[] = [];
    const q = u.get("q")?.trim();
    if (q) { params.push(`%${q}%`); where.push(`(model ILIKE $${params.length} OR manufacturer_name ILIKE $${params.length})`); }
    const cat = Number(u.get("category_id"));
    if (cat) { params.push(cat); where.push(`category_id = $${params.length}`); }
    const man = Number(u.get("manufacturer_id"));
    if (man) { params.push(man); where.push(`manufacturer_id = $${params.length}`); }
    const maxRaw = u.get("max");
    if (maxRaw !== null && maxRaw !== "" && Number.isFinite(Number(maxRaw))) {
      params.push(Number(maxRaw)); where.push(`stock <= $${params.length}`);
    }
    const sql = `SELECT * FROM v_product_stock ${where.length ? "WHERE " + where.join(" AND ") : ""}
                 ORDER BY manufacturer_name, model`;
    return ok(await query(sql, params));
  } catch (e) {
    return fail(e);
  }
}
