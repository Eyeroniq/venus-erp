CREATE OR REPLACE FUNCTION generate_po_id() RETURNS text AS $$
DECLARE
    next_num integer;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(po_id FROM 4) AS integer)), 0) + 1 
    INTO next_num 
    FROM purchase_orders 
    WHERE po_id ~ '^PO-[0-9]+$';
    
    RETURN 'PO-' || LPAD(next_num::text, 3, '0');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION generate_drawing_id() RETURNS text AS $$
DECLARE
    next_num integer;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(drawing_id FROM 5) AS integer)), 0) + 1 
    INTO next_num 
    FROM drawings 
    WHERE drawing_id ~ '^DRW-[0-9]+$';
    
    RETURN 'DRW-' || LPAD(next_num::text, 3, '0');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION generate_task_id() RETURNS text AS $$
DECLARE
    next_num integer;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(task_id FROM 6) AS integer)), 0) + 1 
    INTO next_num 
    FROM tasks 
    WHERE task_id ~ '^TASK-[0-9]+$';
    
    RETURN 'TASK-' || LPAD(next_num::text, 4, '0');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION generate_user_id() RETURNS text AS $$
DECLARE
    next_num integer;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(user_id FROM 5) AS integer)), 0) + 1 
    INTO next_num 
    FROM users 
    WHERE user_id ~ '^USR-[0-9]+$';
    
    RETURN 'USR-' || LPAD(next_num::text, 3, '0');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION generate_company_id() RETURNS text AS $$
DECLARE
    next_num integer;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(company_id FROM 5) AS integer)), 0) + 1 
    INTO next_num 
    FROM companies 
    WHERE company_id ~ '^COM-[0-9]+$';
    
    RETURN 'COM-' || LPAD(next_num::text, 3, '0');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION generate_material_id() RETURNS text AS $$
DECLARE
    next_num integer;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(material_id FROM 5) AS integer)), 0) + 1 
    INTO next_num 
    FROM inventory 
    WHERE material_id ~ '^MAT-[0-9]+$';
    
    RETURN 'MAT-' || LPAD(next_num::text, 3, '0');
END;
$$ LANGUAGE plpgsql;

-- Sequences for numeric IDs
CREATE SEQUENCE user_groups_id_seq;

CREATE SEQUENCE task_groups_task_type_id_seq;

-- Core tables
CREATE TABLE user_groups (
    id bigint NOT NULL DEFAULT nextval ('user_groups_id_seq'),
    name text NOT NULL UNIQUE,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
);

CREATE TABLE companies (
    company_id text NOT NULL DEFAULT generate_company_id (),
    company_name text NOT NULL,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (company_id)
);

CREATE TABLE purchase_orders (
    po_id text NOT NULL DEFAULT generate_po_id(),
    company_id text NOT NULL,
    drawings_assigned text[] NOT NULL DEFAULT '{}',
    deadline_date date NOT NULL,
    status boolean NOT NULL DEFAULT false,
    price decimal(12,2) NOT NULL,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (po_id),
    FOREIGN KEY (company_id) REFERENCES companies (company_id) ON DELETE RESTRICT
);

CREATE TABLE drawings (
    drawing_id text NOT NULL DEFAULT generate_drawing_id(),
    po_id text NOT NULL,
    company_id text NOT NULL,
    drawing_name text NOT NULL,
    tasks_required text[] NOT NULL DEFAULT '{}',
    dispatch boolean NOT NULL DEFAULT false,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (drawing_id),
    FOREIGN KEY (po_id) REFERENCES purchase_orders (po_id) ON DELETE CASCADE,
    FOREIGN KEY (company_id) REFERENCES companies (company_id) ON DELETE RESTRICT
);

CREATE TABLE task_groups (
    task_type_id bigint NOT NULL DEFAULT nextval (
        'task_groups_task_type_id_seq'
    ),
    task_type_name text NOT NULL,
    task_type_details text,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (task_type_id)
);

CREATE TABLE users (
    user_id text NOT NULL DEFAULT generate_user_id (),
    user_group bigint NOT NULL,
    username text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    phone_number text,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login timestamp,
    PRIMARY KEY (user_id),
    FOREIGN KEY (user_group) REFERENCES user_groups (id) ON DELETE RESTRICT
);

CREATE TABLE inventory (
    material_id text NOT NULL DEFAULT generate_material_id (),
    material_name text NOT NULL,
    material_qty decimal(10, 2) NOT NULL DEFAULT 0,
    unit_price decimal(10, 2),
    reorder_level decimal(10, 2) DEFAULT 0,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (material_id)
);

CREATE TABLE tasks (
    task_id text NOT NULL DEFAULT generate_task_id(),
    type_id bigint NOT NULL,
    user_id text NOT NULL,
    po_id text NOT NULL,
    drawing_id text NOT NULL,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    due_date date NOT NULL,
    status boolean NOT NULL DEFAULT false,
    qa_status boolean NOT NULL DEFAULT false,
    details text,
    updated_at timestamp DEFAULT CURRENT_TIMESTAMP,
    materials_assigned text[] NOT NULL DEFAULT '{}',
    material_amount decimal(10,2) NOT NULL DEFAULT 0,
    completed_at timestamp,
    PRIMARY KEY (task_id),
    FOREIGN KEY (type_id) REFERENCES task_groups (task_type_id) ON DELETE RESTRICT,
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE RESTRICT,
    FOREIGN KEY (po_id) REFERENCES purchase_orders (po_id) ON DELETE CASCADE,
    FOREIGN KEY (drawing_id) REFERENCES drawings (drawing_id) ON DELETE CASCADE
);

-- Junction tables
CREATE TABLE drawing_task_types (
    drawing_id text NOT NULL,
    task_type_id bigint NOT NULL,
    PRIMARY KEY (drawing_id, task_type_id),
    FOREIGN KEY (drawing_id) REFERENCES drawings (drawing_id) ON DELETE CASCADE,
    FOREIGN KEY (task_type_id) REFERENCES task_groups (task_type_id) ON DELETE CASCADE
);

CREATE TABLE task_materials (
    task_id text NOT NULL,
    material_id text NOT NULL,
    quantity_used decimal(10, 2) NOT NULL DEFAULT 0,
    assigned_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (task_id, material_id),
    FOREIGN KEY (task_id) REFERENCES tasks (task_id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES inventory (material_id) ON DELETE RESTRICT
);

-- Performance indexes
CREATE INDEX idx_purchase_orders_company_id ON purchase_orders (company_id);

CREATE INDEX idx_purchase_orders_deadline ON purchase_orders (deadline_date);

CREATE INDEX idx_purchase_orders_status ON purchase_orders (status);

CREATE INDEX idx_drawings_po_id ON drawings (po_id);

CREATE INDEX idx_drawings_company_id ON drawings (company_id);

CREATE INDEX idx_tasks_user_id ON tasks (user_id);

CREATE INDEX idx_tasks_po_id ON tasks (po_id);

CREATE INDEX idx_tasks_drawing_id ON tasks (drawing_id);

CREATE INDEX idx_tasks_type_id ON tasks (type_id);

CREATE INDEX idx_tasks_status ON tasks (status);

CREATE INDEX idx_tasks_due_date ON tasks (due_date);

CREATE INDEX idx_tasks_created_at ON tasks (created_at);

CREATE INDEX idx_users_user_group ON users (user_group);

CREATE INDEX idx_users_is_active ON users (is_active);

CREATE INDEX idx_inventory_material_name ON inventory (material_name);

-- Auto-update trigger for updated_at columns
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_purchase_orders_updated_at 
    BEFORE UPDATE ON purchase_orders 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_inventory_updated_at 
    BEFORE UPDATE ON inventory 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tasks_updated_at 
    BEFORE UPDATE ON tasks 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Views for common queries
CREATE VIEW active_tasks AS
SELECT t.task_id, t.due_date, t.status, t.qa_status, u.username, tg.task_type_name, d.drawing_name, po.po_id, c.company_name
FROM
    tasks t
    JOIN users u ON t.user_id = u.user_id
    JOIN task_groups tg ON t.type_id = tg.task_type_id
    JOIN drawings d ON t.drawing_id = d.drawing_id
    JOIN purchase_orders po ON t.po_id = po.po_id
    JOIN companies c ON po.company_id = c.company_id
WHERE
    t.status = false
    AND u.is_active = true;

CREATE VIEW overdue_tasks AS
SELECT *
FROM active_tasks
WHERE
    due_date < CURRENT_DATE;

-- Optional: Create initial data
INSERT INTO user_groups (name) VALUES ('Admin'), ('Production'), ('Worker'), ('QA'), ('Accounts');

INSERT INTO task_groups (task_type_name, task_type_details) VALUES
    ('Design', 'Design and drafting tasks'),
    ('Manufacturing', 'Production and assembly tasks'),
    ('Quality Control', 'Quality assurance and testing'),
    ('Packaging', 'Final packaging and shipping preparation'),
    ('Milling', 'Machining or Sizing as per Drawing'),
    ('Turning', 'Maintaining Diameter and Length as per Drawing'),
    ('Cutting', 'Cutting Raw Material as per size'),
    ('Drilling', 'Drilling as per drawing by taking Reference'),
    ('Surface Grinding', 'Grinding as per Drawing'),
    ('Cylindrical Grinding', 'Grinding ID or OD as per Drawing'),
    ('VMC', 'Maintaining all tolerance as per 3D model and Drawing'),
    ('CNC', 'Turning and Finishing Circular Job as per Drawing or Model'),
    ('Tapping', 'Pass the Tap according to drawing and depth required'),
    ('Surface Treatment', 'Doing Surface Treatment as Mentioned in Drawing'),
    ('Welding', 'Weld as per given Instructions and By refering Drawing');