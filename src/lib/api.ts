/** Обёртка над fetch: возвращает JSON или бросает Error с текстом сообщения сервера. */
export async function api<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `Ошибка запроса (${res.status})`);
  return data as T;
}

export const send = <T = any>(url: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown) =>
  api<T>(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
