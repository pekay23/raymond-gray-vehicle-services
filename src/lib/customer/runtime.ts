export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}
export interface CustomerDatabase { prepare(sql: string): Statement }
export type CustomerRuntime = {
  CUSTOMER_DB?: CustomerDatabase;
  CUSTOMER_AUTH_ENABLED?: string;
  CUSTOMER_OIDC_CLIENT_ID?: string;
  CUSTOMER_OIDC_CLIENT_SECRET?: string;
  CUSTOMER_ORIGIN?: string;
  CUSTOMER_CATCHMENT_ACCEPTANCE_ENABLED?: string;
  VMMS_CATCHMENT_V2_ENABLED?: string;
  VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED?: string;
  VMMS_ORIGIN?: string;
  VEHICLE_SERVICES_ORIGIN?: string;
  VMMS_V2_KEY_ID?: string;
  VMMS_V2_HMAC_SECRET?: string;
};
const key = Symbol.for("raymond-gray.vehicle-services.customer-runtime");
type Globals = typeof globalThis & { [key]?: CustomerRuntime };
// Only immutable Worker bindings are installed here. No request or user data.
export function installCustomerRuntime(env: CustomerRuntime) {
  (globalThis as Globals)[key] = {
    CUSTOMER_DB: env.CUSTOMER_DB, CUSTOMER_AUTH_ENABLED: env.CUSTOMER_AUTH_ENABLED,
    CUSTOMER_OIDC_CLIENT_ID: env.CUSTOMER_OIDC_CLIENT_ID, CUSTOMER_OIDC_CLIENT_SECRET: env.CUSTOMER_OIDC_CLIENT_SECRET,
    CUSTOMER_ORIGIN: env.CUSTOMER_ORIGIN, CUSTOMER_CATCHMENT_ACCEPTANCE_ENABLED: env.CUSTOMER_CATCHMENT_ACCEPTANCE_ENABLED,
    VMMS_CATCHMENT_V2_ENABLED: env.VMMS_CATCHMENT_V2_ENABLED,
    VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED: env.VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED,
    VMMS_ORIGIN: env.VMMS_ORIGIN, VEHICLE_SERVICES_ORIGIN: env.VEHICLE_SERVICES_ORIGIN,
    VMMS_V2_KEY_ID: env.VMMS_V2_KEY_ID, VMMS_V2_HMAC_SECRET: env.VMMS_V2_HMAC_SECRET,
  };
}
export function customerRuntime(): CustomerRuntime {
  return (globalThis as Globals)[key] ?? {};
}
export const CUSTOMER_ISSUER = "https://auth.raymond-gray.org/api/auth";
export function customerConfig(env: CustomerRuntime = customerRuntime()) {
  if (env.CUSTOMER_AUTH_ENABLED !== "true" || !env.CUSTOMER_DB ||
      !env.CUSTOMER_OIDC_CLIENT_ID || !/^[A-Za-z0-9._-]{1,160}$/.test(env.CUSTOMER_OIDC_CLIENT_ID) ||
      !env.CUSTOMER_OIDC_CLIENT_SECRET || env.CUSTOMER_OIDC_CLIENT_SECRET.length < 16 ||
      !env.CUSTOMER_ORIGIN) return null;
  try {
    const url = new URL(env.CUSTOMER_ORIGIN);
    if (url.protocol !== "https:" || url.href !== url.origin + "/") return null;
    return { db: env.CUSTOMER_DB, origin: url.origin, issuer: CUSTOMER_ISSUER,
      clientId: env.CUSTOMER_OIDC_CLIENT_ID, secret: env.CUSTOMER_OIDC_CLIENT_SECRET };
  } catch { return null; }
}
