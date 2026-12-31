import type { CustomerDatabase } from "./runtime";
import type { IdentityServices, VerifiedCustomerLink } from "../catchment/v2-identity";

export const SESSION_COOKIE = "__Host-rg-customer";
export const FLOW_COOKIE = "__Host-rg-customer-flow";
export const SESSION_SECONDS = 3600;
export const FLOW_SECONDS = 600;
const enc = new TextEncoder();
export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
export async function tokenHash(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(token));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
export function readCookie(request: Request, name: string) {
  const entries = (request.headers.get("cookie") ?? "").split(";").map(x => x.trim())
    .filter(x => x.startsWith(name + "="));
  if (entries.length !== 1) return null;
  const value = entries[0].slice(name.length + 1);
  return /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export function cookie(name: string, value: string, seconds: number) {
  return name + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + seconds;
}
export function safeReturn(value: string | null) {
  if (!value) return "/book/catchment";
  if (value === "/book/catchment" || value === "/book/catchment/track") return value;
  const match = /^\/book\/catchment\/track\?request=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(value);
  return match ? "/book/catchment/track?request=" + match[1] : "/book/catchment";
}
export type LoginTransaction = { nonce: string; verifier: string; return_path: string };
export type SessionLink = VerifiedCustomerLink & { customerId: string; sessionHash: string; linkVersion: number };
export class CustomerStore {
  constructor(readonly db: CustomerDatabase, readonly clock = () => Math.floor(Date.now() / 1000)) {}
  async start(state: string, browser: string, tx: LoginTransaction, purpose: "login" | "logout" = "login") {
    await this.db.prepare("INSERT INTO customer_login_transactions(state_hash,browser_hash,nonce,verifier,return_path,expires_at,purpose) VALUES(?,?,?,?,?,?,?)")
      .bind(await tokenHash(state), await tokenHash(browser), tx.nonce, tx.verifier, safeReturn(tx.return_path), this.clock() + FLOW_SECONDS, purpose).run();
  }
  async consume(state: string, browser: string, purpose: "login" | "logout" = "login"): Promise<LoginTransaction | null> {
    return this.db.prepare("DELETE FROM customer_login_transactions WHERE state_hash=? AND browser_hash=? AND expires_at>? AND purpose=? RETURNING nonce,verifier,return_path")
      .bind(await tokenHash(state), await tokenHash(browser), this.clock(), purpose).first<LoginTransaction>();
  }
  async createSession(issuer: string, subject: string, token: string, providerSid: string) {
    const row = await this.db.prepare(`INSERT INTO customer_sessions(token_hash,customer_id,link_version,provider_sid,created_at,expires_at)
      SELECT ?,id,version,?,?,? FROM customer_links WHERE issuer=? AND subject=? AND active=1
      AND NOT EXISTS (SELECT 1 FROM customer_logout_events e WHERE e.issuer=customer_links.issuer
        AND e.provider_sid=? AND (e.subject IS NULL OR e.subject=customer_links.subject)) RETURNING customer_id`)
      .bind(await tokenHash(token), providerSid, this.clock(), this.clock() + SESSION_SECONDS, issuer, subject, providerSid).first<{ customer_id: string }>();
    return !!row;
  }
  async resolve(request: Request): Promise<SessionLink | null> {
    const token = readCookie(request, SESSION_COOKIE);
    if (!token) return null;
    const hash = await tokenHash(token);
    const row = await this.db.prepare(`SELECT l.id,l.vmms_subject,l.version FROM customer_sessions s
      JOIN customer_links l ON l.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>?
      AND l.active=1 AND l.version=s.link_version`).bind(hash, this.clock())
      .first<{ id: string; vmms_subject: string; version: number }>();
    if (!row) return null;
    const vehicles = await this.db.prepare("SELECT vehicle_reference FROM customer_vehicle_links WHERE customer_id=? AND active=1 ORDER BY vehicle_reference")
      .bind(row.id).all<{ vehicle_reference: string }>();
    return { subject: row.vmms_subject, vehicleReferences: vehicles.results.map(v => v.vehicle_reference),
      customerId: row.id, sessionHash: hash, linkVersion: row.version };
  }
  async backchannel(event: { jti: string; issuer: string; sid: string; subject?: string; issuedAt: number }) {
    await this.db.prepare(`INSERT OR IGNORE INTO customer_logout_events
      (token_id_hash,issuer,provider_sid,subject,issued_at,recorded_at) VALUES(?,?,?,?,?,?)`)
      .bind(await tokenHash(event.jti), event.issuer, event.sid, event.subject ?? null, event.issuedAt, this.clock()).run();
  }
  async revoke(request: Request) {
    const token = readCookie(request, SESSION_COOKIE);
    if (token) await this.db.prepare("DELETE FROM customer_sessions WHERE token_hash=?").bind(await tokenHash(token)).run();
  }
  async consent(link: SessionLink, input: Parameters<IdentityServices["recordConsent"]>[1]) {
    // Recheck the session and link in the write itself. A duplicate must match
    // every bound field, including the original session.
    await this.db.prepare(`INSERT OR IGNORE INTO customer_consents
      (delivery_id,customer_id,session_hash,request_id,quote_id,disclosure_digest,decision,recorded_at)
      SELECT ?,l.id,s.token_hash,?,?,?,?,? FROM customer_sessions s JOIN customer_links l ON l.id=s.customer_id
      WHERE s.token_hash=? AND l.id=? AND l.version=? AND s.link_version=l.version AND l.active=1 AND s.expires_at>?`)
      .bind(input.deliveryId, input.externalRequestId, input.quoteId, input.disclosureDigest, input.decision,
        this.clock(), link.sessionHash, link.customerId, link.linkVersion, this.clock()).run();
    const row = await this.db.prepare(`SELECT 1 AS ok FROM customer_consents c
      JOIN customer_sessions s ON s.token_hash=c.session_hash AND s.customer_id=c.customer_id
      JOIN customer_links l ON l.id=s.customer_id
      WHERE c.delivery_id=? AND c.customer_id=? AND c.session_hash=? AND c.request_id=?
      AND c.quote_id IS ? AND c.disclosure_digest IS ? AND c.decision=?
      AND l.active=1 AND l.version=? AND s.link_version=l.version AND s.expires_at>?`)
      .bind(input.deliveryId, link.customerId, link.sessionHash, input.externalRequestId, input.quoteId,
        input.disclosureDigest, input.decision, link.linkVersion, this.clock()).first<{ ok: number }>();
    return row ? "vehicle-services:" + input.deliveryId : null;
  }
}
export function customerIdentityFor(db: CustomerDatabase): IdentityServices {
  const store = new CustomerStore(db);
  return {
    resolve: request => store.resolve(request),
    async recordConsent(link, input) {
      if (!("customerId" in link) || !("sessionHash" in link) || !("linkVersion" in link)) return null;
      return store.consent(link as SessionLink, input);
    },
  };
}
