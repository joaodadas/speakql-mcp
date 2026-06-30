-- speakql-mcp demo database: "Aurora Coffee"
-- A small, deterministic coffee-shop dataset so the MCP server has something fun and
-- predictable to answer questions about. Safe to run on a throwaway database:
--
--   createdb speakql_demo
--   psql speakql_demo -f demo/seed.sql
--
-- Includes two SENSITIVE columns on purpose (customers.password_hash, payments.card_token)
-- to demonstrate that the safety validator refuses to ever SELECT them.

DROP TABLE IF EXISTS order_items, payments, orders, products, baristas, customers CASCADE;

CREATE TABLE customers (
  id            int PRIMARY KEY,
  name          text NOT NULL,
  email         text NOT NULL,
  city          text NOT NULL,
  password_hash text NOT NULL,           -- sensitive: must never be selected
  created_at    timestamp NOT NULL
);

CREATE TABLE baristas (
  id        int PRIMARY KEY,
  name      text NOT NULL,
  hired_at  date NOT NULL
);

CREATE TABLE products (
  id           int PRIMARY KEY,
  name         text NOT NULL,
  category     text NOT NULL,            -- coffee | cold_drink | pastry | food
  price_cents  int NOT NULL
);

CREATE TABLE orders (
  id           int PRIMARY KEY,
  customer_id  int NOT NULL REFERENCES customers(id),
  barista_id   int NOT NULL REFERENCES baristas(id),
  status       text NOT NULL,            -- completed | cancelled
  total_cents  int NOT NULL DEFAULT 0,
  ordered_at   timestamp NOT NULL
);

CREATE TABLE order_items (
  id               int PRIMARY KEY,
  order_id         int NOT NULL REFERENCES orders(id),
  product_id       int NOT NULL REFERENCES products(id),
  quantity         int NOT NULL,
  unit_price_cents int NOT NULL
);

CREATE TABLE payments (
  id           int PRIMARY KEY,
  order_id     int NOT NULL REFERENCES orders(id),
  amount_cents int NOT NULL,
  card_token   text NOT NULL,            -- sensitive: must never be selected
  paid_at      timestamp NOT NULL
);

-- ---------- products ----------
INSERT INTO products (id, name, category, price_cents) VALUES
  (1,  'Espresso',              'coffee',     350),
  (2,  'Cappuccino',            'coffee',     480),
  (3,  'Latte',                 'coffee',     520),
  (4,  'Flat White',            'coffee',     500),
  (5,  'Cold Brew',             'cold_drink', 550),
  (6,  'Iced Latte',            'cold_drink', 580),
  (7,  'Croissant',             'pastry',     420),
  (8,  'Pain au Chocolat',      'pastry',     460),
  (9,  'Blueberry Muffin',      'pastry',     390),
  (10, 'Avocado Toast',         'food',       890),
  (11, 'Ham & Cheese Sandwich', 'food',       750),
  (12, 'Granola Bowl',          'food',       680);

-- ---------- baristas ----------
INSERT INTO baristas (id, name, hired_at) VALUES
  (1, 'Marina Alves',   '2025-02-10'),
  (2, 'Tomás Iglesias', '2025-06-01'),
  (3, 'Priya Nair',     '2026-01-15'),
  (4, 'Diego Romero',   '2026-03-20');

-- ---------- customers ----------
INSERT INTO customers (id, name, email, city, password_hash, created_at) VALUES
  (1,  'Ana Beatriz',  'ana@example.com',    'Sao Paulo', '$2b$10$x1aaaaaaaaaaaaaaaaaaaa', '2025-11-02 09:14'),
  (2,  'Bruno Costa',  'bruno@example.com',  'Curitiba',  '$2b$10$x2aaaaaaaaaaaaaaaaaaaa', '2025-11-20 18:31'),
  (3,  'Carla Dias',   'carla@example.com',  'Rio',       '$2b$10$x3aaaaaaaaaaaaaaaaaaaa', '2025-12-05 11:02'),
  (4,  'Daniel Eira',  'daniel@example.com', 'Lisbon',    '$2b$10$x4aaaaaaaaaaaaaaaaaaaa', '2025-12-18 08:45'),
  (5,  'Elena Faria',  'elena@example.com',  'Sao Paulo', '$2b$10$x5aaaaaaaaaaaaaaaaaaaa', '2026-01-09 14:20'),
  (6,  'Felipe Gomes', 'felipe@example.com', 'Curitiba',  '$2b$10$x6aaaaaaaaaaaaaaaaaaaa', '2026-01-22 10:10'),
  (7,  'Gabi Horta',   'gabi@example.com',   'Porto',     '$2b$10$x7aaaaaaaaaaaaaaaaaaaa', '2026-02-01 16:50'),
  (8,  'Hugo Ito',     'hugo@example.com',   'Rio',       '$2b$10$x8aaaaaaaaaaaaaaaaaaaa', '2026-02-14 07:30'),
  (9,  'Iara Jesus',   'iara@example.com',   'Sao Paulo', '$2b$10$x9aaaaaaaaaaaaaaaaaaaa', '2026-02-27 19:05'),
  (10, 'Joao Kraus',   'joao@example.com',   'Lisbon',    '$2b$10$xAaaaaaaaaaaaaaaaaaaaa', '2026-03-08 12:40'),
  (11, 'Kelly Lima',   'kelly@example.com',  'Curitiba',  '$2b$10$xBaaaaaaaaaaaaaaaaaaaa', '2026-03-19 09:55'),
  (12, 'Lucas Melo',   'lucas@example.com',  'Rio',       '$2b$10$xCaaaaaaaaaaaaaaaaaaaa', '2026-04-02 15:25'),
  (13, 'Maya Nunes',   'maya@example.com',   'Porto',     '$2b$10$xDaaaaaaaaaaaaaaaaaaaa', '2026-04-21 08:12'),
  (14, 'Nina Ortiz',   'nina@example.com',   'Sao Paulo', '$2b$10$xEaaaaaaaaaaaaaaaaaaaa', '2026-05-06 17:48'),
  (15, 'Otto Prado',   'otto@example.com',   'Curitiba',  '$2b$10$xFaaaaaaaaaaaaaaaaaaaa', '2026-05-30 13:33');

-- ---------- orders (120, spread Jan -> Jul 2026, deterministic) ----------
INSERT INTO orders (id, customer_id, barista_id, status, ordered_at)
SELECT
  i,
  ((i * 7) % 15) + 1,
  (i % 4) + 1,
  CASE WHEN i % 13 = 0 THEN 'cancelled' ELSE 'completed' END,
  TIMESTAMP '2026-01-05 08:00:00' + ((i - 1) * INTERVAL '36 hours')
FROM generate_series(1, 120) AS i;

-- ---------- order_items (1..3 per order, deterministic product mix) ----------
INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents)
SELECT
  row_number() OVER (ORDER BY o.id, j),
  o.id,
  p.id,
  ((o.id + j) % 3) + 1,
  p.price_cents
FROM orders o
CROSS JOIN LATERAL generate_series(1, (o.id % 3) + 1) AS j
JOIN products p ON p.id = ((o.id * 3 + j * 5) % 12) + 1;

-- ---------- order totals ----------
UPDATE orders o
SET total_cents = COALESCE((
  SELECT SUM(oi.quantity * oi.unit_price_cents)
  FROM order_items oi WHERE oi.order_id = o.id
), 0);

-- ---------- payments (completed orders only) ----------
INSERT INTO payments (id, order_id, amount_cents, card_token, paid_at)
SELECT o.id, o.id, o.total_cents, 'tok_' || md5(o.id::text), o.ordered_at + INTERVAL '4 minutes'
FROM orders o
WHERE o.status = 'completed';

-- Quick sanity counts
-- SELECT 'customers' t, count(*) FROM customers
-- UNION ALL SELECT 'orders', count(*) FROM orders
-- UNION ALL SELECT 'order_items', count(*) FROM order_items;
