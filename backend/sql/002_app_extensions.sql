-- Extensions on top of the reference schema (sql/001_reference_schema.sql).
-- These add the fields the ERP frontend displays and a quality-issue log.

-- Companies (customers / suppliers): contact details
ALTER TABLE companies
    ADD COLUMN contact_person text,
    ADD COLUMN email text,
    ADD COLUMN phone text,
    ADD COLUMN is_active boolean NOT NULL DEFAULT true;

-- Purchase orders: free-text notes
ALTER TABLE purchase_orders
    ADD COLUMN notes text;

-- Inventory: classification, unit of measure and storage location
ALTER TABLE inventory
    ADD COLUMN category text NOT NULL DEFAULT 'raw'
        CHECK (category IN ('raw', 'wip', 'finished', 'tool', 'packaging')),
    ADD COLUMN unit text NOT NULL DEFAULT 'pcs',
    ADD COLUMN location text;

-- Users / employees: profile fields
ALTER TABLE users
    ADD COLUMN full_name text,
    ADD COLUMN email text,
    ADD COLUMN position text;

-- Quality issues (non-conformance reports)
CREATE OR REPLACE FUNCTION generate_issue_id() RETURNS text AS $$
DECLARE
    next_num integer;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(issue_id FROM 4) AS integer)), 0) + 1
    INTO next_num
    FROM quality_issues
    WHERE issue_id ~ '^QI-[0-9]+$';

    RETURN 'QI-' || LPAD(next_num::text, 3, '0');
END;
$$ LANGUAGE plpgsql;

CREATE TABLE quality_issues (
    issue_id text NOT NULL DEFAULT generate_issue_id(),
    title text NOT NULL,
    description text,
    task_id text REFERENCES tasks (task_id) ON DELETE SET NULL,
    drawing_id text REFERENCES drawings (drawing_id) ON DELETE SET NULL,
    reported_by text REFERENCES users (user_id) ON DELETE SET NULL,
    severity text NOT NULL DEFAULT 'Medium'
        CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
    status text NOT NULL DEFAULT 'Open'
        CHECK (status IN ('Open', 'In Progress', 'Resolved')),
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at timestamp,
    PRIMARY KEY (issue_id)
);

CREATE INDEX idx_quality_issues_status ON quality_issues (status);
CREATE INDEX idx_quality_issues_drawing_id ON quality_issues (drawing_id);
