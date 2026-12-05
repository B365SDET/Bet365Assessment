-- Test data for data-driven UI tests (tests/e2e/cart.datadriven.spec.ts).
-- Loaded into an in-memory SQLite database by tests/support/data/db.ts.
-- Prices are the catalogue prices observed on automationexercise.com (Rs.).

CREATE TABLE products (
    id        INTEGER PRIMARY KEY,
    name      TEXT    NOT NULL UNIQUE,
    category  TEXT    NOT NULL,
    price     INTEGER NOT NULL CHECK (price > 0)
);

CREATE TABLE cart_cases (
    case_id    TEXT    PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity   INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 5),
    enabled    INTEGER NOT NULL DEFAULT 1,
    notes      TEXT
);

INSERT INTO products (id, name, category, price) VALUES
    (1, 'Blue Top',         'Tops',    500),
    (2, 'Men Tshirt',       'Tshirts', 400),
    (3, 'Sleeveless Dress', 'Dress',   1000),
    (4, 'Stylish Dress',    'Dress',   1500);

INSERT INTO cart_cases (case_id, product_id, quantity, enabled, notes) VALUES
    ('TC-UI-06', 1, 1, 1, 'Women > Tops, single item'),
    ('TC-UI-07', 2, 1, 1, 'Men > Tshirts, single item'),
    ('TC-UI-08', 3, 2, 1, 'Quantity 2: total = 2 x price'),
    ('TC-UI-09', 4, 1, 0, 'Disabled row: shows how to switch a case off without deleting it');
