-- Job cards (format VE/QA/04): one per part/drawing batch, with its process rows,
-- the drawing PDF, surface treatment and sign-offs. Processes are a master list
-- (machine + process) that users are qualified for (their operator roles).

CREATE TABLE processes (
    process_id bigserial PRIMARY KEY,
    machine_name text NOT NULL,
    process_name text NOT NULL,
    sort_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (machine_name, process_name)
);

-- the standard rows of the VE/QA/04 job card
INSERT INTO processes (machine_name, process_name, sort_order) VALUES
    ('Cutting Mc.', 'Cutting', 1),
    ('Milling Mc.', 'Machining', 2),
    ('Milling Mc.', 'Key way', 3),
    ('Milling Mc.', 'Slot', 4),
    ('Lathe Mc.', 'Machining', 5),
    ('Lathe Mc.', 'Boring', 6),
    ('Lathe Mc.', 'Threading', 7),
    ('DRO Mc.', 'Drilling', 8),
    ('DRO Mc.', 'Boring', 9),
    ('DRO Mc.', 'Tapping', 10),
    ('DRO Mc.', 'Slotting', 11),
    ('DRO Mc.', 'Key way', 12),
    ('Surface Gr. Mc.', 'Grinding', 13),
    ('Cyln. Gr. Mc.', 'ID Grinding', 14),
    ('Cyln. Gr. Mc.', 'OD Grinding', 15),
    ('VMC', 'Machining', 16),
    ('VMC', 'Drilling', 17),
    ('VMC', 'Tapping', 18),
    ('VMC', 'Threading', 19),
    ('VMC', 'Boring', 20),
    ('Drill Mc.', 'Drilling', 21),
    ('Drill Mc.', 'Tapping', 22),
    ('Drill Mc.', 'Chamfering', 23),
    ('Engraving Mc.', 'Identification', 24),
    ('Welding Mc.', 'Fillet size', 25),
    ('Welding Mc.', 'Chamfering', 26),
    ('Welding Mc.', 'Aesthetic look', 27);

-- operator roles: which processes each user is qualified to run
CREATE TABLE user_processes (
    user_id text NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    process_id bigint NOT NULL REFERENCES processes (process_id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, process_id)
);

CREATE OR REPLACE FUNCTION generate_job_card_id() RETURNS text AS $$
DECLARE
    next_num integer;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(job_card_id FROM 4) AS integer)), 0) + 1
    INTO next_num
    FROM job_cards
    WHERE job_card_id ~ '^JC-[0-9]+$';
    RETURN 'JC-' || LPAD(next_num::text, 3, '0');
END;
$$ LANGUAGE plpgsql;

CREATE TABLE job_cards (
    job_card_id text NOT NULL DEFAULT generate_job_card_id() PRIMARY KEY,
    drawing_number text NOT NULL,
    part_name text,
    revision text,
    company_id text REFERENCES companies (company_id) ON DELETE SET NULL,
    customer_name text,
    po_id text REFERENCES purchase_orders (po_id) ON DELETE SET NULL,
    drawing_id text REFERENCES drawings (drawing_id) ON DELETE SET NULL,
    po_number text,
    quantity numeric(12, 3) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    estimated_time text,
    start_date date,
    completion_date date,
    format_no text NOT NULL DEFAULT 'VE/QA/04',
    surface_treatments text[] NOT NULL DEFAULT '{}',
    surface_treatment_other text,
    machine_down_time text,
    prepared_by text,
    inspected_by text,
    approved_by text,
    notes text,
    drawing_file_name text,
    drawing_file_type text,
    drawing_file bytea,
    created_by text REFERENCES users (user_id) ON DELETE SET NULL,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_job_cards_drawing_number ON job_cards (drawing_number);

CREATE TRIGGER update_job_cards_updated_at
    BEFORE UPDATE ON job_cards
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE job_card_operations (
    operation_id bigserial PRIMARY KEY,
    job_card_id text NOT NULL REFERENCES job_cards (job_card_id) ON DELETE CASCADE,
    sr_no integer NOT NULL,
    sequence_no integer,
    process_id bigint REFERENCES processes (process_id) ON DELETE SET NULL,
    machine_name text NOT NULL,
    process_name text NOT NULL,
    operator_id text REFERENCES users (user_id) ON DELETE SET NULL,
    operator_name text,
    work_date date,
    required_dimension text,
    observation text,
    qty_inspected numeric(12, 3),
    qty_accepted numeric(12, 3),
    qty_rework numeric(12, 3),
    qty_rejected numeric(12, 3),
    remarks text
);

CREATE INDEX idx_job_card_operations_card ON job_card_operations (job_card_id);
