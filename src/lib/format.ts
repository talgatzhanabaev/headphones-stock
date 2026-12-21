const rub = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 });

export const money = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : rub.format(Number(v)));

/** «2026-12-19» → «19.12.2026» */
export const fmtDate = (v: unknown) => {
  if (!v) return "—";
  const [y, m, d] = String(v).slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
};

export const today = () => new Date().toLocaleDateString("sv-SE"); // ГГГГ-ММ-ДД в локальном часовом поясе
