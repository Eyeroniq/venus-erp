-- Job card rows are filled in stage by stage on the Process tab.
-- Each process belongs to a shop-floor stage (1-6); each job card row records whether the
-- job needs it (ticked when the card is made) and whether it is done.

ALTER TABLE processes ADD COLUMN stage smallint CHECK (stage BETWEEN 1 AND 7);

UPDATE processes SET stage = CASE
    WHEN machine_name ILIKE 'Cutting%' THEN 1
    WHEN machine_name ILIKE 'Milling%' OR machine_name ILIKE 'Lathe%' THEN 2
    WHEN machine_name ILIKE 'DRO%' OR machine_name ILIKE 'VMC%' OR machine_name ILIKE 'Drill%'
         OR machine_name ILIKE 'CNC%' OR machine_name ILIKE 'Welding%' THEN 3
    WHEN machine_name ILIKE 'Surface Gr%' OR machine_name ILIKE 'Cyln%' OR machine_name ILIKE '%Grind%' THEN 4
    WHEN machine_name ILIKE 'Engraving%' THEN 5
    WHEN machine_name ILIKE 'Surface Treatment%' THEN 6
END;

ALTER TABLE job_card_operations
    ADD COLUMN stage smallint CHECK (stage BETWEEN 1 AND 7),
    ADD COLUMN required boolean NOT NULL DEFAULT false,
    ADD COLUMN done boolean NOT NULL DEFAULT false;

UPDATE job_card_operations o SET stage = p.stage FROM processes p WHERE o.process_id = p.process_id;
-- rows already filled in count as needed and done
UPDATE job_card_operations SET required = true, done = true
WHERE operator_name IS NOT NULL AND qty_inspected IS NOT NULL;

-- one job card per order line
CREATE UNIQUE INDEX uq_job_cards_drawing ON job_cards (drawing_id) WHERE drawing_id IS NOT NULL;
