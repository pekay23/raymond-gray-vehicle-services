CREATE TABLE staging_proof_run (
 id TEXT PRIMARY KEY CHECK(id='catchment-synthetic-v2'),
 state TEXT NOT NULL CHECK(state IN ('ready','running','complete')),
 result TEXT
);
-- Owner inserts a single ready row only for the approved window.
