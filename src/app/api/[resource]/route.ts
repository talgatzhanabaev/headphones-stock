import { extractValues, getResource, listSql } from "@/lib/crud";
import { query } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ resource: string }> };

// GET /api/{resource} — список записей
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const r = getResource((await params).resource);
    return ok(await query(listSql(r)));
  } catch (e) {
    return fail(e);
  }
}

// POST /api/{resource} — создание записи
export async function POST(req: Request, { params }: Ctx) {
  try {
    const r = getResource((await params).resource);
    const values = extractValues(r, await readJson(req));
    const cols = r.fields.map((f) => f.name).join(", ");
    const marks = r.fields.map((_, i) => `$${i + 1}`).join(", ");
    const rows = await query(`INSERT INTO ${r.table} (${cols}) VALUES (${marks}) RETURNING *`, values);
    return ok(rows[0], 201);
  } catch (e) {
    return fail(e);
  }
}
