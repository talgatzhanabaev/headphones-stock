-- =====================================================================
--  Форма учёта продукции для онлайн-магазина наушников
--  СУБД: PostgreSQL 13+
--  Модель: IDEF1X (3НФ). Запуск:  psql -U postgres -d headphones -f database.sql
-- =====================================================================

-- ---------- 0. Очистка (для повторного запуска) ----------------------
DROP VIEW     IF EXISTS v_product_movements;
DROP VIEW     IF EXISTS v_product_stock;
DROP TABLE    IF EXISTS order_items, orders, receipt_items, receipts,
                        products, clients, employees, suppliers,
                        manufacturers, categories CASCADE;
DROP FUNCTION IF EXISTS fn_product_stock(INT, INT);
DROP FUNCTION IF EXISTS trg_order_items_check_stock();
DROP FUNCTION IF EXISTS trg_orders_check_reactivation();
DROP FUNCTION IF EXISTS trg_receipt_items_check_stock();

-- ---------- 1. Справочники --------------------------------------------
CREATE TABLE categories (
    category_id  SERIAL       PRIMARY KEY,
    name         VARCHAR(100) NOT NULL UNIQUE
);
COMMENT ON TABLE categories IS 'Категория наушников (вкладыши, накладные, полноразмерные и т.д.)';

CREATE TABLE manufacturers (
    manufacturer_id SERIAL       PRIMARY KEY,
    name            VARCHAR(100) NOT NULL UNIQUE,
    country         VARCHAR(100) NOT NULL
);
COMMENT ON TABLE manufacturers IS 'Производитель товара';

CREATE TABLE suppliers (
    supplier_id SERIAL       PRIMARY KEY,
    name        VARCHAR(150) NOT NULL UNIQUE,
    phone       VARCHAR(30),
    email       VARCHAR(100)
);
COMMENT ON TABLE suppliers IS 'Поставщик, поставляющий товар в магазин';

CREATE TABLE employees (
    employee_id SERIAL       PRIMARY KEY,
    last_name   VARCHAR(50)  NOT NULL,
    first_name  VARCHAR(50)  NOT NULL,
    middle_name VARCHAR(50),
    job_title   VARCHAR(100) NOT NULL
);
COMMENT ON TABLE employees IS 'Сотрудник (кладовщик, менеджер)';

CREATE TABLE clients (
    client_id   SERIAL       PRIMARY KEY,
    last_name   VARCHAR(50)  NOT NULL,
    first_name  VARCHAR(50)  NOT NULL,
    middle_name VARCHAR(50),
    phone       VARCHAR(30),
    email       VARCHAR(100) UNIQUE
);
COMMENT ON TABLE clients IS 'Клиент (покупатель)';

-- ---------- 2. Товары -------------------------------------------------
CREATE TABLE products (
    product_id      SERIAL        PRIMARY KEY,
    category_id     INT           NOT NULL REFERENCES categories(category_id),
    manufacturer_id INT           NOT NULL REFERENCES manufacturers(manufacturer_id),
    model           VARCHAR(100)  NOT NULL,
    price           NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    connection_type VARCHAR(30)   NOT NULL DEFAULT 'Bluetooth'
                    CHECK (connection_type IN ('Проводные', 'Bluetooth', 'Проводные и Bluetooth')),
    description     TEXT,
    UNIQUE (manufacturer_id, model)
);
COMMENT ON TABLE  products       IS 'Товар (модель наушников). Остаток не хранится, а вычисляется';
COMMENT ON COLUMN products.price IS 'Текущая розничная цена';

-- ---------- 3. Поступления --------------------------------------------
CREATE TABLE receipts (
    receipt_id     SERIAL      PRIMARY KEY,
    supplier_id    INT         NOT NULL REFERENCES suppliers(supplier_id),
    employee_id    INT         NOT NULL REFERENCES employees(employee_id),
    receipt_date   DATE        NOT NULL DEFAULT CURRENT_DATE,
    invoice_number VARCHAR(50) NOT NULL,
    UNIQUE (supplier_id, invoice_number)
);
COMMENT ON TABLE receipts IS 'Поступление: приход партии товара от поставщика по накладной';

CREATE TABLE receipt_items (
    receipt_id     INT           NOT NULL REFERENCES receipts(receipt_id) ON DELETE CASCADE,
    product_id     INT           NOT NULL REFERENCES products(product_id),
    quantity       INT           NOT NULL CHECK (quantity > 0),
    purchase_price NUMERIC(10,2) NOT NULL CHECK (purchase_price >= 0),
    PRIMARY KEY (receipt_id, product_id)
);
COMMENT ON TABLE receipt_items IS 'Позиция поступления (разрешает связь M:N «Поступление — Товар»)';

-- ---------- 4. Заказы -------------------------------------------------
CREATE TABLE orders (
    order_id    SERIAL      PRIMARY KEY,
    client_id   INT         NOT NULL REFERENCES clients(client_id),
    employee_id INT         NOT NULL REFERENCES employees(employee_id),
    order_date  DATE        NOT NULL DEFAULT CURRENT_DATE,
    status      VARCHAR(20) NOT NULL DEFAULT 'Новый'
                CHECK (status IN ('Новый', 'Отгружен', 'Отменён')),
    city        VARCHAR(100) NOT NULL,
    street      VARCHAR(100) NOT NULL,
    house       VARCHAR(20)  NOT NULL,
    apartment   VARCHAR(20)
);
COMMENT ON TABLE orders IS 'Заказ клиента: по нему товар резервируется и отгружается со склада';

CREATE TABLE order_items (
    order_id   INT           NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id INT           NOT NULL REFERENCES products(product_id),
    quantity   INT           NOT NULL CHECK (quantity > 0),
    sale_price NUMERIC(10,2) NOT NULL CHECK (sale_price >= 0),
    PRIMARY KEY (order_id, product_id)
);
COMMENT ON TABLE order_items IS 'Позиция заказа (разрешает связь M:N «Заказ — Товар»)';

-- ---------- 5. Индексы по внешним ключам ------------------------------
CREATE INDEX idx_products_category     ON products(category_id);
CREATE INDEX idx_products_manufacturer ON products(manufacturer_id);
CREATE INDEX idx_receipts_supplier     ON receipts(supplier_id);
CREATE INDEX idx_receipts_employee     ON receipts(employee_id);
CREATE INDEX idx_receipt_items_product ON receipt_items(product_id);
CREATE INDEX idx_orders_client         ON orders(client_id);
CREATE INDEX idx_orders_employee       ON orders(employee_id);
CREATE INDEX idx_order_items_product   ON order_items(product_id);

-- ---------- 6. Остаток товара и контроль целостности ------------------
-- Остаток = сумма поступлений минус сумма позиций неотменённых заказов.
-- p_exclude_order позволяет посчитать остаток без учёта одного заказа.
CREATE FUNCTION fn_product_stock(p_product_id INT, p_exclude_order INT DEFAULT NULL)
RETURNS INT AS $$
    SELECT (
        COALESCE((SELECT SUM(ri.quantity) FROM receipt_items ri
                  WHERE ri.product_id = p_product_id), 0)
      - COALESCE((SELECT SUM(oi.quantity)
                    FROM order_items oi
                    JOIN orders o ON o.order_id = oi.order_id
                   WHERE oi.product_id = p_product_id
                     AND o.status <> 'Отменён'
                     AND (p_exclude_order IS NULL OR oi.order_id <> p_exclude_order)), 0)
    )::INT;
$$ LANGUAGE sql;   -- VOLATILE: каждый вызов видит свежие данные

-- 6.1 Нельзя заказать больше, чем есть на складе
CREATE FUNCTION trg_order_items_check_stock() RETURNS TRIGGER AS $$
DECLARE
    v_status TEXT;
    v_stock  INT;
    v_name   TEXT;
BEGIN
    SELECT status INTO v_status FROM orders WHERE order_id = NEW.order_id;
    IF v_status IS DISTINCT FROM 'Отменён' THEN
        PERFORM pg_advisory_xact_lock(NEW.product_id);   -- защита от гонок
        v_stock := fn_product_stock(NEW.product_id, NEW.order_id);
        IF NEW.quantity > v_stock THEN
            SELECT m.name || ' ' || p.model INTO v_name
              FROM products p JOIN manufacturers m ON m.manufacturer_id = p.manufacturer_id
             WHERE p.product_id = NEW.product_id;
            RAISE EXCEPTION 'Недостаточно товара «%» на складе: доступно %, требуется %',
                            v_name, v_stock, NEW.quantity;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER order_items_check_stock
    BEFORE INSERT OR UPDATE ON order_items
    FOR EACH ROW EXECUTE FUNCTION trg_order_items_check_stock();

-- 6.2 При возврате заказа из «Отменён» в рабочий статус товар должен быть в наличии
CREATE FUNCTION trg_orders_check_reactivation() RETURNS TRIGGER AS $$
DECLARE
    r        RECORD;
    v_stock  INT;
    v_name   TEXT;
BEGIN
    IF OLD.status = 'Отменён' AND NEW.status <> 'Отменён' THEN
        FOR r IN SELECT product_id, quantity FROM order_items
                  WHERE order_id = NEW.order_id ORDER BY product_id LOOP
            PERFORM pg_advisory_xact_lock(r.product_id);
            v_stock := fn_product_stock(r.product_id, NEW.order_id);
            IF r.quantity > v_stock THEN
                SELECT m.name || ' ' || p.model INTO v_name
                  FROM products p JOIN manufacturers m ON m.manufacturer_id = p.manufacturer_id
                 WHERE p.product_id = r.product_id;
                RAISE EXCEPTION 'Нельзя восстановить заказ: товара «%» доступно %, требуется %',
                                v_name, v_stock, r.quantity;
            END IF;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER orders_check_reactivation
    BEFORE UPDATE OF status ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_orders_check_reactivation();

-- 6.3 Нельзя уменьшить или удалить поступление, если остаток станет отрицательным
CREATE FUNCTION trg_receipt_items_check_stock() RETURNS TRIGGER AS $$
DECLARE
    v_name TEXT;
BEGIN
    PERFORM pg_advisory_xact_lock(OLD.product_id);
    IF fn_product_stock(OLD.product_id) < 0 THEN
        SELECT m.name || ' ' || p.model INTO v_name
          FROM products p JOIN manufacturers m ON m.manufacturer_id = p.manufacturer_id
         WHERE p.product_id = OLD.product_id;
        RAISE EXCEPTION 'Нельзя изменить или удалить поступление: остаток товара «%» станет отрицательным', v_name;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER receipt_items_check_stock
    AFTER UPDATE OR DELETE ON receipt_items
    FOR EACH ROW EXECUTE FUNCTION trg_receipt_items_check_stock();

-- ---------- 7. Представления ------------------------------------------
-- 7.1 Остатки товаров
CREATE VIEW v_product_stock AS
SELECT p.product_id,
       p.model,
       c.category_id,
       c.name            AS category_name,
       m.manufacturer_id,
       m.name            AS manufacturer_name,
       p.price,
       COALESCE(r.qty, 0)::INT                      AS received,
       COALESCE(s.qty, 0)::INT                      AS ordered,
       (COALESCE(r.qty, 0) - COALESCE(s.qty, 0))::INT AS stock
  FROM products p
  JOIN categories    c ON c.category_id     = p.category_id
  JOIN manufacturers m ON m.manufacturer_id = p.manufacturer_id
  LEFT JOIN (SELECT product_id, SUM(quantity) AS qty
               FROM receipt_items GROUP BY product_id) r ON r.product_id = p.product_id
  LEFT JOIN (SELECT oi.product_id, SUM(oi.quantity) AS qty
               FROM order_items oi
               JOIN orders o ON o.order_id = oi.order_id
              WHERE o.status <> 'Отменён'
              GROUP BY oi.product_id) s ON s.product_id = p.product_id;

-- 7.2 Движение товара (приход и расход по документам)
CREATE VIEW v_product_movements AS
SELECT ri.product_id,
       r.receipt_date                       AS op_date,
       0                                    AS kind,
       r.receipt_id                         AS doc_id,
       'Поступление'                        AS op_type,
       'Накладная ' || r.invoice_number     AS doc_label,
       s.name                               AS counterparty,
       ri.quantity                          AS delta,
       ri.purchase_price                    AS price
  FROM receipt_items ri
  JOIN receipts r  ON r.receipt_id  = ri.receipt_id
  JOIN suppliers s ON s.supplier_id = r.supplier_id
UNION ALL
SELECT oi.product_id,
       o.order_date,
       1,
       o.order_id,
       'Заказ',
       'Заказ № ' || o.order_id,
       cl.last_name || ' ' || cl.first_name,
       -oi.quantity,
       oi.sale_price
  FROM order_items oi
  JOIN orders  o  ON o.order_id   = oi.order_id
  JOIN clients cl ON cl.client_id = o.client_id
 WHERE o.status <> 'Отменён';

-- ---------- 8. Тестовые данные ----------------------------------------
INSERT INTO categories (name) VALUES
    ('Внутриканальные (TWS)'), ('Накладные'), ('Полноразмерные'), ('Игровые гарнитуры');

INSERT INTO manufacturers (name, country) VALUES
    ('Sony', 'Япония'), ('JBL', 'США'), ('Sennheiser', 'Германия'),
    ('Apple', 'США'), ('Xiaomi', 'Китай'), ('HyperX', 'США');

INSERT INTO suppliers (name, phone, email) VALUES
    ('ООО «АудиоТрейд»',  '+7 (900) 000-00-01', 'sales@audiotrade.example.com'),
    ('ООО «Маркет-Опт»',  '+7 (900) 000-00-02', 'opt@marketopt.example.com'),
    ('ИП Соколов А. В.',  '+7 (900) 000-00-03', 'sokolov@example.com');

INSERT INTO employees (last_name, first_name, middle_name, job_title) VALUES
    ('Кузнецова', 'Мария',   'Ивановна',   'Менеджер'),
    ('Орлов',     'Дмитрий', 'Сергеевич',  'Кладовщик'),
    ('Белова',    'Анна',    'Павловна',   'Кладовщик'),
    ('Смирнов',   'Илья',    'Олегович',   'Менеджер');

INSERT INTO clients (last_name, first_name, middle_name, phone, email) VALUES
    ('Иванов',   'Пётр',   'Андреевич',   '+7 (912) 000-10-01', 'ivanov@example.com'),
    ('Петрова',  'Ольга',  'Викторовна',  '+7 (912) 000-10-02', 'petrova@example.com'),
    ('Сидоров',  'Артём',  'Николаевич',  '+7 (912) 000-10-03', 'sidorov@example.com'),
    ('Козлова',  'Елена',  'Романовна',   '+7 (912) 000-10-04', 'kozlova@example.com'),
    ('Морозов',  'Кирилл', NULL,          '+7 (912) 000-10-05', 'morozov@example.com');

INSERT INTO products (category_id, manufacturer_id, model, price, connection_type, description) VALUES
    (3, 1, 'WH-1000XM5',    29990, 'Bluetooth',            'Полноразмерные беспроводные наушники с шумоподавлением'),
    (1, 1, 'WF-1000XM5',    24990, 'Bluetooth',            'Беспроводные вкладыши с шумоподавлением'),
    (2, 2, 'Tune 520BT',     4990, 'Bluetooth',            'Накладные беспроводные наушники'),
    (2, 2, 'Tune 760NC',     8990, 'Bluetooth',            'Накладные наушники с шумоподавлением'),
    (3, 3, 'HD 560S',       17990, 'Проводные',            'Открытые студийные наушники'),
    (3, 3, 'Momentum 4',    27990, 'Проводные и Bluetooth','Полноразмерные наушники с двумя вариантами подключения'),
    (1, 4, 'AirPods Pro 2', 21990, 'Bluetooth',            'Беспроводные вкладыши с шумоподавлением'),
    (1, 5, 'Redmi Buds 5',   2990, 'Bluetooth',            'Бюджетные беспроводные вкладыши'),
    (4, 6, 'Cloud II',       8990, 'Проводные',            'Игровая гарнитура с микрофоном'),
    (4, 6, 'Cloud Alpha',    9990, 'Проводные',            'Игровая гарнитура с двухкамерными излучателями');

INSERT INTO receipts (supplier_id, employee_id, receipt_date, invoice_number) VALUES
    (1, 2, '2026-11-10', 'НК-1001'),
    (2, 3, '2026-11-18', 'МО-554'),
    (3, 2, '2026-12-02', 'СА-17'),
    (1, 3, '2026-12-12', 'НК-1042');

INSERT INTO receipt_items (receipt_id, product_id, quantity, purchase_price) VALUES
    (1, 1, 20, 22000), (1, 2, 15, 18000), (1, 3, 40, 3000), (1, 4, 25, 6500),
    (2, 5, 12, 13000), (2, 6, 10, 21000), (2, 7, 20, 16500), (2, 8, 60, 1900),
    (3, 9, 30, 6200),  (3, 10, 25, 7000), (3, 3, 20, 3100),
    (4, 1, 10, 22500), (4, 7, 10, 17000);

INSERT INTO orders (client_id, employee_id, order_date, status, city, street, house, apartment) VALUES
    (1, 1, '2026-11-20', 'Отгружен', 'Тюмень', 'Республики',  '12', '45'),
    (2, 4, '2026-11-25', 'Отгружен', 'Тюмень', 'Мельникайте', '70', '12'),
    (3, 1, '2026-12-05', 'Отгружен', 'Тюмень', 'Широтная',    '105', NULL),
    (4, 4, '2026-12-15', 'Новый',    'Тюмень', 'Ленина',      '3',  '7'),
    (5, 1, '2026-12-18', 'Отменён',  'Тюмень', 'Герцена',     '58', '101'),
    (1, 4, '2026-12-19', 'Новый',    'Тюмень', 'Республики',  '12', '45');

INSERT INTO order_items (order_id, product_id, quantity, sale_price) VALUES
    (1, 1, 2, 29990), (1, 3, 1, 4990),
    (2, 7, 3, 21990), (2, 8, 5, 2990),
    (3, 9, 2, 8990),  (3, 5, 1, 17990),
    (4, 2, 2, 24990), (4, 6, 1, 27990),
    (5, 4, 3, 8990),
    (6, 8, 10, 2990), (6, 3, 5, 4990), (6, 6, 7, 27990);

-- ---------- 9. Примеры запросов для отчёта ----------------------------
-- Остатки по товарам:
--   SELECT manufacturer_name, model, received, ordered, stock FROM v_product_stock ORDER BY 1, 2;
-- Товары с низким остатком (5 шт. и меньше):
--   SELECT manufacturer_name, model, stock FROM v_product_stock WHERE stock <= 5 ORDER BY stock;
-- Сумма заказов по клиентам:
--   SELECT c.last_name, SUM(oi.quantity * oi.sale_price) AS total
--     FROM clients c JOIN orders o USING (client_id) JOIN order_items oi USING (order_id)
--    WHERE o.status <> 'Отменён' GROUP BY c.client_id ORDER BY total DESC;
