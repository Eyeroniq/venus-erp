-- Shop-floor stages for every order line (drawing):
--   1 Cutting (raw material check)      2 Machining (decide where it goes)
--   3 VMC / Drilling / CNC              4 Grinding (surface, cylindrical or both)
--   5 Engraving                         6 Surface treatment
--   7 Quality check and dispatch        8 Done
ALTER TABLE drawings
    ADD COLUMN stage smallint NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 8),
    ADD COLUMN stage_details jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN stage_updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- lines already dispatched are done
UPDATE drawings SET stage = 8 WHERE dispatch;

CREATE INDEX idx_drawings_stage ON drawings (stage);

CREATE TABLE drawing_stage_history (
    history_id bigserial PRIMARY KEY,
    drawing_id text NOT NULL REFERENCES drawings (drawing_id) ON DELETE CASCADE,
    from_stage smallint NOT NULL,
    to_stage smallint NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    note text,
    user_id text REFERENCES users (user_id) ON DELETE SET NULL,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_drawing_stage_history_drawing ON drawing_stage_history (drawing_id);

-- row 28 of the VE/QA/04 job card
INSERT INTO processes (machine_name, process_name, sort_order)
VALUES ('Surface Treatment', 'Surface treatment', 28)
ON CONFLICT (machine_name, process_name) DO NOTHING;
