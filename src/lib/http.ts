import { NextResponse } from "next/server";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });

/** Переводит ошибки PostgreSQL в понятные сообщения для пользователя. */
export function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  const err = e as { code?: string; message?: string; detail?: string };
  switch (err.code) {
    case "23505":
      return NextResponse.json({ error: "Такая запись уже существует" }, { status: 409 });
    case "23503": {
      const inUse = /still referenced/i.test(err.detail ?? "");
      return NextResponse.json(
        { error: inUse ? "Запись используется в других данных — удаление невозможно" : "Указана несуществующая связанная запись" },
        { status: 409 },
      );
    }
    case "23514":
      return NextResponse.json({ error: "Значение не проходит проверку ограничений базы данных" }, { status: 400 });
    case "23502":
      return NextResponse.json({ error: "Не заполнено обязательное поле" }, { status: 400 });
    case "22P02":
    case "22007":
    case "22008":
      return NextResponse.json({ error: "Некорректный формат данных" }, { status: 400 });
    case "P0001": // RAISE EXCEPTION из триггеров
      return NextResponse.json({ error: err.message ?? "Операция отклонена" }, { status: 409 });
  }
  console.error(e);
  return NextResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
}

export function toInt(v: unknown, label: string, min = 1): number {
  const n = Number(v);
  if (v === "" || v === null || v === undefined || !Number.isInteger(n) || n < min)
    throw new HttpError(400, `Поле «${label}» должно быть целым числом не меньше ${min}`);
  return n;
}

export function toMoney(v: unknown, label: string): number {
  const n = Number(v);
  if (v === "" || v === null || v === undefined || !Number.isFinite(n) || n < 0)
    throw new HttpError(400, `Поле «${label}» должно быть неотрицательным числом`);
  return Math.round(n * 100) / 100;
}

export function toDate(v: unknown, label: string): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))
    throw new HttpError(400, `Поле «${label}» должно быть датой`);
  return v;
}

export function toText(v: unknown, label: string, required = true, max = 200): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) {
    if (required) throw new HttpError(400, `Поле «${label}» обязательно`);
    return null;
  }
  if (s.length > max) throw new HttpError(400, `Поле «${label}» слишком длинное`);
  return s;
}

export async function readJson(req: Request): Promise<Record<string, any>> {
  try {
    const body = await req.json();
    if (body && typeof body === "object") return body;
  } catch {}
  throw new HttpError(400, "Некорректное тело запроса");
}

export function parseId(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(404, "Запись не найдена");
  return n;
}
