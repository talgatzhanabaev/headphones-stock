// Описание справочников и товаров. Файл используется и на сервере, и в браузере:
// по нему строятся SQL-запросы CRUD и формы «Объекты».

export type Row = Record<string, any>;
export type FieldType = "text" | "email" | "number" | "select" | "textarea";

export interface Field {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  ref?: string;          // ключ ресурса для выпадающего списка (внешний ключ)
  options?: string[];    // фиксированный список значений
  min?: number;
  step?: string;
  max?: number;
}

export interface Column {
  key: string;
  label: string;
  format?: "money";
  align?: "right";
}

export interface Resource {
  key: string;
  title: string;      // заголовок раздела
  single: string;     // название одной записи
  table: string;
  pk: string;
  orderBy: string;
  fields: Field[];
  columns: Column[];
  optionLabel: (r: Row) => string;
}

export const CONNECTION_TYPES = ["Проводные", "Bluetooth", "Проводные и Bluetooth"];

const fio = (r: Row) => `${r.last_name} ${r.first_name}${r.middle_name ? " " + r.middle_name : ""}`;

export const RESOURCES: Record<string, Resource> = {
  products: {
    key: "products", title: "Товары", single: "товар", table: "products", pk: "product_id",
    orderBy: "product_id",
    fields: [
      { name: "manufacturer_id", label: "Производитель", type: "select", ref: "manufacturers", required: true },
      { name: "model", label: "Модель", type: "text", required: true, max: 100 },
      { name: "category_id", label: "Категория", type: "select", ref: "categories", required: true },
      { name: "connection_type", label: "Тип подключения", type: "select", options: CONNECTION_TYPES, required: true },
      { name: "price", label: "Цена, ₽", type: "number", required: true, min: 0, step: "0.01" },
      { name: "description", label: "Описание", type: "textarea", max: 1000 },
    ],
    columns: [
      { key: "manufacturer_name", label: "Производитель" },
      { key: "model", label: "Модель" },
      { key: "category_name", label: "Категория" },
      { key: "connection_type", label: "Подключение" },
      { key: "price", label: "Цена", format: "money", align: "right" },
    ],
    optionLabel: (r) => `${r.manufacturer_name} ${r.model}`,
  },
  categories: {
    key: "categories", title: "Категории", single: "категорию", table: "categories", pk: "category_id",
    orderBy: "name",
    fields: [{ name: "name", label: "Название", type: "text", required: true, max: 100 }],
    columns: [{ key: "name", label: "Название" }],
    optionLabel: (r) => r.name,
  },
  manufacturers: {
    key: "manufacturers", title: "Производители", single: "производителя", table: "manufacturers", pk: "manufacturer_id",
    orderBy: "name",
    fields: [
      { name: "name", label: "Название", type: "text", required: true, max: 100 },
      { name: "country", label: "Страна", type: "text", required: true, max: 100 },
    ],
    columns: [{ key: "name", label: "Название" }, { key: "country", label: "Страна" }],
    optionLabel: (r) => r.name,
  },
  suppliers: {
    key: "suppliers", title: "Поставщики", single: "поставщика", table: "suppliers", pk: "supplier_id",
    orderBy: "name",
    fields: [
      { name: "name", label: "Название", type: "text", required: true, max: 150 },
      { name: "phone", label: "Телефон", type: "text", max: 30 },
      { name: "email", label: "Email", type: "email", max: 100 },
    ],
    columns: [{ key: "name", label: "Название" }, { key: "phone", label: "Телефон" }, { key: "email", label: "Email" }],
    optionLabel: (r) => r.name,
  },
  clients: {
    key: "clients", title: "Клиенты", single: "клиента", table: "clients", pk: "client_id",
    orderBy: "last_name, first_name",
    fields: [
      { name: "last_name", label: "Фамилия", type: "text", required: true, max: 50 },
      { name: "first_name", label: "Имя", type: "text", required: true, max: 50 },
      { name: "middle_name", label: "Отчество", type: "text", max: 50 },
      { name: "phone", label: "Телефон", type: "text", max: 30 },
      { name: "email", label: "Email", type: "email", max: 100 },
    ],
    columns: [
      { key: "last_name", label: "Фамилия" }, { key: "first_name", label: "Имя" },
      { key: "middle_name", label: "Отчество" }, { key: "phone", label: "Телефон" }, { key: "email", label: "Email" },
    ],
    optionLabel: fio,
  },
  employees: {
    key: "employees", title: "Сотрудники", single: "сотрудника", table: "employees", pk: "employee_id",
    orderBy: "last_name, first_name",
    fields: [
      { name: "last_name", label: "Фамилия", type: "text", required: true, max: 50 },
      { name: "first_name", label: "Имя", type: "text", required: true, max: 50 },
      { name: "middle_name", label: "Отчество", type: "text", max: 50 },
      { name: "job_title", label: "Должность", type: "text", required: true, max: 100 },
    ],
    columns: [
      { key: "last_name", label: "Фамилия" }, { key: "first_name", label: "Имя" },
      { key: "middle_name", label: "Отчество" }, { key: "job_title", label: "Должность" },
    ],
    optionLabel: fio,
  },
};

export const RESOURCE_ORDER = ["products", "categories", "manufacturers", "suppliers", "clients", "employees"];

export const ORDER_STATUSES = ["Новый", "Отгружен", "Отменён"] as const;
