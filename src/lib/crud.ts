import { HttpError, toInt, toMoney, toText } from "./http";
import { Field, RESOURCES, Resource, Row } from "./resources";

export function getResource(key: string): Resource {
  const r = RESOURCES[key];
  if (!r) throw new HttpError(404, "Раздел не найден");
  return r;
}

/** SQL для списка записей (для товаров добавлены названия категории и производителя). */
export function listSql(r: Resource): string {
  if (r.key === "products") {
    return `SELECT p.*, c.name AS category_name, m.name AS manufacturer_name
              FROM products p
              JOIN categories c    ON c.category_id = p.category_id
              JOIN manufacturers m ON m.manufacturer_id = p.manufacturer_id
             ORDER BY m.name, p.model`;
  }
  return `SELECT * FROM ${r.table} ORDER BY ${r.orderBy}`;
}

function coerce(f: Field, raw: unknown): unknown {
  switch (f.type) {
    case "number":
      if (raw === "" || raw == null) {
        if (f.required) throw new HttpError(400, `Поле «${f.label}» обязательно`);
        return null;
      }
      return toMoney(raw, f.label);
    case "select":
      if (f.ref) return toInt(raw, f.label);
      if (raw === "" || raw == null) {
        if (f.required) throw new HttpError(400, `Поле «${f.label}» обязательно`);
        return null;
      }
      if (!f.options?.includes(String(raw))) throw new HttpError(400, `Недопустимое значение поля «${f.label}»`);
      return String(raw);
    case "email": {
      const s = toText(raw, f.label, !!f.required, f.max ?? 200);
      if (s && !/^\S+@\S+\.\S+$/.test(s)) throw new HttpError(400, "Некорректный адрес электронной почты");
      return s;
    }
    default:
      return toText(raw, f.label, !!f.required, f.max ?? 200);
  }
}

/** Проверяет тело запроса и возвращает значения полей в порядке r.fields. */
export function extractValues(r: Resource, body: Row): unknown[] {
  return r.fields.map((f) => coerce(f, body[f.name]));
}
