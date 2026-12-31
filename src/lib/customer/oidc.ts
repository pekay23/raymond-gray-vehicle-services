import {
  discovery, ClientSecretBasic, enableNonRepudiationChecks, buildAuthorizationUrl,
  calculatePKCECodeChallenge, randomState, randomNonce, randomPKCECodeVerifier,
  authorizationCodeGrant, buildEndSessionUrl, customFetch, type CustomFetch,
} from "openid-client";
import { CUSTOMER_ISSUER } from "./runtime";
import { createRemoteJWKSet, jwtVerify, customFetch as joseFetch } from "jose";

export type CustomerOidcConfig = { issuer: string; origin: string; clientId: string; secret: string };
export type Authorization = { state: string; nonce: string; verifier: string };
export interface CustomerOidc {
  authorize(): Promise<Authorization & { url: URL }>;
  exchange(callback: URL, tx: Authorization): Promise<{ issuer: string; subject: string; sessionId: string }>;
  logout(state: string): Promise<URL | null>;
  verifyLogout(token: string): Promise<{ issuer: string; sid: string; subject?: string; jti: string; issuedAt: number }>;
}
export function createCustomerOidc(config: CustomerOidcConfig, transport?: CustomFetch): CustomerOidc {
  if (config.issuer !== CUSTOMER_ISSUER) throw new Error("Unexpected issuer");
  let configuration: ReturnType<typeof discovery> | undefined;
  let logoutKeys: ReturnType<typeof createRemoteJWKSet> | undefined;
  let logoutJwksUri: string | undefined;
  async function client() {
    if (!configuration) {
      const pending = discovery(new URL(config.issuer), config.clientId, undefined, ClientSecretBasic(config.secret), transport ? { [customFetch]: transport } : undefined)
        .then(c => {
          if (c.serverMetadata().issuer !== config.issuer) throw new Error("Unexpected issuer");
          enableNonRepudiationChecks(c);
          return c;
        });
      configuration = pending;
      void pending.catch(() => { if (configuration === pending) configuration = undefined; });
    }
    return configuration;
  }
  return {
    async authorize() {
      const c = await client();
      const state = randomState(), nonce = randomNonce(), verifier = randomPKCECodeVerifier();
      const url = buildAuthorizationUrl(c, {
        redirect_uri: config.origin + "/api/auth/customer/oidc/callback",
        response_type: "code", scope: "openid", state, nonce,
        code_challenge: await calculatePKCECodeChallenge(verifier), code_challenge_method: "S256",
      });
      return { state, nonce, verifier, url };
    },
    async exchange(callback, tx) {
      const tokens = await authorizationCodeGrant(await client(), callback, {
        expectedState: tx.state, expectedNonce: tx.nonce, pkceCodeVerifier: tx.verifier,
      });
      const claims = tokens.claims();
      if (!claims || claims.iss !== config.issuer || typeof claims.sub !== "string" ||
          !claims.sub || claims.sub.length > 255 || typeof claims.sid !== "string" ||
          !claims.sid || claims.sid.length > 255) throw new Error("Invalid identity");
      return { issuer: claims.iss, subject: claims.sub, sessionId: claims.sid };
    },
    async verifyLogout(token) {
      const metadata = (await client()).serverMetadata();
      const jwks = new URL(metadata.jwks_uri!);
      if (jwks.origin !== new URL(config.issuer).origin) throw new Error("Unexpected JWKS");
      if (!logoutKeys || logoutJwksUri !== jwks.href) {
        logoutKeys = transport
          ? createRemoteJWKSet(jwks, { [joseFetch]: transport as unknown as typeof fetch })
          : createRemoteJWKSet(jwks);
        logoutJwksUri = jwks.href;
      }
      const { payload } = await jwtVerify(token, logoutKeys, {
        issuer: config.issuer, audience: config.clientId,
        algorithms: ["RS256", "PS256", "ES256", "EdDSA"], maxTokenAge: "5m", clockTolerance: 30,
        requiredClaims: ["iss", "aud", "iat", "jti", "events", "sid"],
      });
      const events = payload.events as Record<string, unknown> | undefined;
      const event = events?.["http://schemas.openid.net/event/backchannel-logout"];
      if ("nonce" in payload || !events || typeof events !== "object" || Array.isArray(events) ||
          !event || typeof event !== "object" || Array.isArray(event) ||
          typeof payload.sid !== "string" || !payload.sid || payload.sid.length > 255 ||
          typeof payload.jti !== "string" || !payload.jti || payload.jti.length > 255 ||
          (payload.sub !== undefined && (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 255)) ||
          typeof payload.iat !== "number") throw new Error("Invalid logout token");
      return { issuer: config.issuer, sid: payload.sid, subject: payload.sub, jti: payload.jti, issuedAt: payload.iat };
    },
    async logout(state) {
      const c = await client();
      if (!c.serverMetadata().end_session_endpoint) return null;
      return buildEndSessionUrl(c, { client_id: config.clientId,
        post_logout_redirect_uri: config.origin + "/api/auth/customer/oidc/logout/callback", state });
    },
  };
}

let cached: { config: CustomerOidcConfig; provider: CustomerOidc } | undefined;
export function customerOidc(config: CustomerOidcConfig) {
  if (!cached || cached.config.issuer !== config.issuer || cached.config.origin !== config.origin ||
      cached.config.clientId !== config.clientId || cached.config.secret !== config.secret)
    cached = { config, provider: createCustomerOidc(config) };
  return cached.provider;
}
