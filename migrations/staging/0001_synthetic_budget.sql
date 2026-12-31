-- Apply only to the separately approved isolated staging database.
CREATE TABLE staging_catchment_budget (
  proof_id TEXT PRIMARY KEY CHECK (proof_id='catchment-synthetic-v2'),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL CHECK (ends_at>starts_at AND ends_at-starts_at<=900),
  used INTEGER NOT NULL DEFAULT 0 CHECK (used>=0 AND used<=20)
);
-- No window is activated by migration. An authorized owner must insert one
-- reviewed window. Never reset used during a proof.
CREATE TRIGGER staging_budget_no_reset BEFORE UPDATE ON staging_catchment_budget
WHEN NEW.proof_id<>OLD.proof_id OR NEW.starts_at<>OLD.starts_at OR NEW.ends_at<>OLD.ends_at
  OR NEW.used<>OLD.used+1
BEGIN SELECT RAISE(ABORT,'Budget is immutable except for reservations'); END;
CREATE TRIGGER staging_budget_no_delete BEFORE DELETE ON staging_catchment_budget
BEGIN SELECT RAISE(ABORT,'Budget cannot be reset'); END;
