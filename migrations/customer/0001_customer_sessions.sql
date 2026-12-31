PRAGMA foreign_keys = ON;

-- Provision links only through a separately reviewed administrative process.
CREATE TABLE customer_links (
  id TEXT PRIMARY KEY,
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  vmms_subject TEXT NOT NULL,
  evidence_reference TEXT NOT NULL CHECK (length(evidence_reference) > 0),
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE (issuer, subject),
  UNIQUE (vmms_subject)
);
CREATE TABLE customer_vehicle_links (
  customer_id TEXT NOT NULL REFERENCES customer_links(id),
  vehicle_reference TEXT NOT NULL,
  evidence_reference TEXT NOT NULL CHECK (length(evidence_reference) > 0),
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0,1)),
  PRIMARY KEY (customer_id, vehicle_reference)
);
CREATE TABLE customer_login_transactions (
  state_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('login','logout')),
  browser_hash TEXT NOT NULL,
  nonce TEXT NOT NULL,
  verifier TEXT NOT NULL,
  return_path TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE customer_sessions (
  token_hash TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customer_links(id),
  link_version INTEGER NOT NULL,
  provider_sid TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX customer_sessions_expiry ON customer_sessions(expires_at);
CREATE TABLE customer_consents (
  delivery_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customer_links(id),
  session_hash TEXT NOT NULL,
  request_id TEXT NOT NULL,
  quote_id TEXT,
  disclosure_digest TEXT,
  decision TEXT NOT NULL CHECK (decision IN ('accept','callback')),
  recorded_at INTEGER NOT NULL
);
-- Link revocation and version changes invalidate existing sessions immediately.
-- Vehicle link changes are read on every request.

CREATE INDEX customer_sessions_provider ON customer_sessions(provider_sid, customer_id);
CREATE TABLE customer_logout_events (
  token_id_hash TEXT PRIMARY KEY,
  issuer TEXT NOT NULL,
  provider_sid TEXT NOT NULL,
  subject TEXT,
  issued_at INTEGER NOT NULL,
  recorded_at INTEGER NOT NULL
);
CREATE TRIGGER customer_backchannel_revoke AFTER INSERT ON customer_logout_events
BEGIN
  DELETE FROM customer_sessions WHERE provider_sid=NEW.provider_sid
    AND customer_id IN (SELECT id FROM customer_links WHERE issuer=NEW.issuer
      AND (NEW.subject IS NULL OR subject=NEW.subject));
END;
CREATE TABLE customer_link_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id TEXT NOT NULL,
  vehicle_reference TEXT,
  event TEXT NOT NULL,
  evidence_reference TEXT NOT NULL,
  recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER customer_identity_immutable BEFORE UPDATE OF issuer,subject,vmms_subject ON customer_links
BEGIN SELECT RAISE(ABORT,'Customer identity is immutable'); END;
CREATE TRIGGER customer_link_created AFTER INSERT ON customer_links
BEGIN INSERT INTO customer_link_audit(customer_id,event,evidence_reference)
  VALUES(NEW.id,'customer-link-created',NEW.evidence_reference); END;
CREATE TRIGGER customer_link_status AFTER UPDATE OF active ON customer_links WHEN OLD.active<>NEW.active
BEGIN
  UPDATE customer_links SET version=OLD.version+1 WHERE id=NEW.id;
  INSERT INTO customer_link_audit(customer_id,event,evidence_reference)
    VALUES(NEW.id,CASE NEW.active WHEN 1 THEN 'customer-link-enabled' ELSE 'customer-link-revoked' END,NEW.evidence_reference);
END;
CREATE TRIGGER customer_vehicle_created AFTER INSERT ON customer_vehicle_links
BEGIN INSERT INTO customer_link_audit(customer_id,vehicle_reference,event,evidence_reference)
  VALUES(NEW.customer_id,NEW.vehicle_reference,'vehicle-link-created',NEW.evidence_reference); END;
CREATE TRIGGER customer_vehicle_status AFTER UPDATE OF active ON customer_vehicle_links WHEN OLD.active<>NEW.active
BEGIN INSERT INTO customer_link_audit(customer_id,vehicle_reference,event,evidence_reference)
  VALUES(NEW.customer_id,NEW.vehicle_reference,CASE NEW.active WHEN 1 THEN 'vehicle-link-enabled' ELSE 'vehicle-link-revoked' END,NEW.evidence_reference); END;
CREATE TRIGGER customer_consent_immutable_update BEFORE UPDATE ON customer_consents
BEGIN SELECT RAISE(ABORT,'Consent is immutable'); END;
CREATE TRIGGER customer_consent_immutable_delete BEFORE DELETE ON customer_consents
BEGIN SELECT RAISE(ABORT,'Consent is immutable'); END;
CREATE TRIGGER customer_link_status_evidence BEFORE UPDATE OF active ON customer_links
WHEN OLD.active<>NEW.active AND OLD.evidence_reference=NEW.evidence_reference
BEGIN SELECT RAISE(ABORT,'New approval or revocation evidence is required'); END;
CREATE TRIGGER customer_vehicle_status_evidence BEFORE UPDATE OF active ON customer_vehicle_links
WHEN OLD.active<>NEW.active AND OLD.evidence_reference=NEW.evidence_reference
BEGIN SELECT RAISE(ABORT,'New approval or revocation evidence is required'); END;
CREATE TRIGGER customer_vehicle_identity_immutable BEFORE UPDATE OF customer_id,vehicle_reference ON customer_vehicle_links
BEGIN SELECT RAISE(ABORT,'Vehicle link identity is immutable'); END;
CREATE TRIGGER customer_link_no_delete BEFORE DELETE ON customer_links
BEGIN SELECT RAISE(ABORT,'Revoke the link instead'); END;
CREATE TRIGGER customer_vehicle_no_delete BEFORE DELETE ON customer_vehicle_links
BEGIN SELECT RAISE(ABORT,'Revoke the vehicle link instead'); END;
