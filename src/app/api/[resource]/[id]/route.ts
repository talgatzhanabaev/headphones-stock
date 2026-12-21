import { extractValues, getResource } from "@/lib/crud";
import { query } from "@/lib/db";
import { HttpError, fail, ok, parseId, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ resource: string; id: string }> };

// PUT /api/{resource}/{id} — изменение записи
export async function PUT(req: Request, { params }: Ctx) {
  try {
    const p = await params;
    const r = getResource(p.resource);
    const id = parseId(p.id);
    const values = extractValues(r, await readJson(req));
    const sets = r.fields.map((f, i) => `${f.name} = $${i + 1}`).join(", ");
    const rows = await query(
      `UPDATE ${r.table} SET ${sets} WHERE ${r.pk} = $${r.fields.length + 1} RETURNING *`,
      [...values, id],
    );
    if (!rows.length) throw new HttpError(404, "Запись не найдена");
    return ok(rows[0]);
  } catch (e) {
    return fail(e);
  }
}

// DELETE /api/{resource}/{id} — удаление записи
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const p = await params;
    const r = getResource(p.resource);
    const rows = await query(`DELETE FROM ${r.table} WHERE ${r.pk} = $1 RETURNING ${r.pk}`, [parseId(p.id)]);
    if (!rows.length) throw new HttpError(404, "Запись не найдена");
    return ok({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
