-- Purchase orders as customers send them: their PO number, dates and terms, and per-line
-- quantity, price and delivery date. Each line item is a drawing (a part to manufacture).

ALTER TABLE purchase_orders
    ADD COLUMN customer_po_number text,
    ADD COLUMN po_date date,
    ADD COLUMN payment_terms text,
    ADD COLUMN delivery_terms text,
    ADD COLUMN currency text NOT NULL DEFAULT 'INR',
    ADD COLUMN source_file text;

-- the same customer PO cannot be recorded twice
CREATE UNIQUE INDEX uq_purchase_orders_customer_po
    ON purchase_orders (company_id, customer_po_number)
    WHERE customer_po_number IS NOT NULL;

ALTER TABLE drawings
    ADD COLUMN item_no text,
    ADD COLUMN part_number text,
    ADD COLUMN quantity numeric(12, 3) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    ADD COLUMN unit text NOT NULL DEFAULT 'PC',
    ADD COLUMN unit_price numeric(12, 2) CHECK (unit_price IS NULL OR unit_price >= 0),
    ADD COLUMN delivery_date date,
    ADD COLUMN hsn_code text;

ALTER TABLE companies
    ADD COLUMN gstin text;
