import { customerConfig, customerRuntime, type CustomerRuntime } from "./runtime";
import { customerOidc, type CustomerOidc, type CustomerOidcConfig } from "./oidc";
import { CustomerStore, cookie, FLOW_COOKIE, FLOW_SECONDS, randomToken, readCookie, safeReturn,
  SESSION_COOKIE, SESSION_SECONDS } from "./store";

const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
function json(data: unknown, status = 200) { return Response.json(data, { status, headers }); }
function redirect(url: string | URL, cookies: string[] = []) {
  const h = new Headers(headers);
  h.set("Location", String(url));
  for (const value of cookies) h.append("Set-Cookie", value);
  return new Response(null, { status: 303, headers: h });
}
type Dependencies = { env?: CustomerRuntime; provider?: (c: CustomerOidcConfig) => CustomerOidc };
export async function customerAuthHandler(request: Request, action: string, deps: Dependencies = {}) {
  const config = customerConfig(deps.env ?? customerRuntime());
  if (!config) return action === "session" ? json({ configured: false, authenticated: false }) : json({ error: "Customer sign-in is unavailable." }, 503);
  const url = new URL(request.url);
  if (url.origin !== config.origin) return json({ error: "Request could not be verified." }, 403);
  const exactPaths: Record<string, string> = {
    callback: "/api/auth/customer/oidc/callback",
    "logout-callback": "/api/auth/customer/oidc/logout/callback",
    backchannel: "/api/auth/customer/oidc/backchannel-logout",
  };
  if (exactPaths[action] && url.pathname !== exactPaths[action]) return json({ error: "Unknown action." }, 404);
  const store = new CustomerStore(config.db);
  const provider = () => (deps.provider ?? customerOidc)(config);
  try {
    if (action === "session" && request.method === "GET") {
      const link = await store.resolve(request);
      return json({ configured: true, authenticated: !!link, vehicles: link?.vehicleReferences ?? [] });
    }
    if (action === "login" && request.method === "GET") {
      const browser = randomToken();
      const auth = await provider().authorize();
      if (auth.url.origin !== new URL(config.issuer).origin) throw new Error("Unexpected authorization endpoint");
      await store.start(auth.state, browser, { nonce: auth.nonce, verifier: auth.verifier,
        return_path: safeReturn(url.searchParams.get("returnTo")) });
      return redirect(auth.url, [cookie(FLOW_COOKIE, browser, FLOW_SECONDS)]);
    }
    if (action === "callback" && request.method === "GET") {
      const state = url.searchParams.get("state"), browser = readCookie(request, FLOW_COOKIE);
      if (!state || url.searchParams.getAll("state").length !== 1 || !browser)
        return redirect("/book/catchment?account=failed");
      const tx = await store.consume(state, browser);
      if (!tx) return redirect("/book/catchment?account=failed");
      try {
        const identity = await provider().exchange(url, { state, nonce: tx.nonce, verifier: tx.verifier });
        if (identity.issuer !== config.issuer) throw new Error();
        const token = randomToken();
        if (!await store.createSession(identity.issuer, identity.subject, token, identity.sessionId))
          return redirect("/book/catchment?account=pending", [cookie(FLOW_COOKIE, "", 0)]);
        await store.revoke(request);
        return redirect(safeReturn(tx.return_path), [cookie(FLOW_COOKIE, "", 0), cookie(SESSION_COOKIE, token, SESSION_SECONDS)]);
      } catch {
        return redirect("/book/catchment?account=failed", [cookie(FLOW_COOKIE, "", 0)]);
      }
    }
    if (action === "logout" && request.method === "POST") {
      if (request.headers.get("origin") !== config.origin) return json({ error: "Request could not be verified." }, 403);
      await store.revoke(request);
      // Shared sign-out is explicitly requested. Local revocation happens first.
      if (url.searchParams.get("shared") === "1") {
        try {
          const state = randomToken(), browser = randomToken();
          const target = await provider().logout(state);
          if (target && target.origin === new URL(config.issuer).origin) {
            await store.start(state, browser, { nonce: "", verifier: "", return_path: "/book/catchment" }, "logout");
            return redirect(target, [cookie(SESSION_COOKIE, "", 0), cookie(FLOW_COOKIE, browser, FLOW_SECONDS)]);
          }
        } catch { /* Local sign-out has already succeeded. */ }
      }
      return redirect("/book/catchment", [cookie(SESSION_COOKIE, "", 0), cookie(FLOW_COOKIE, "", 0)]);
    }
    if (action === "backchannel" && request.method === "POST") {
      if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded") ||
          Number(request.headers.get("content-length") || 0) > 16384) return json({ error: "Invalid logout request." }, 400);
      const reader = request.body?.getReader();
      if (!reader) return json({ error: "Invalid logout request." }, 400);
      const chunks: Uint8Array[] = []; let length = 0;
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.length;
        if (length > 16384) { await reader.cancel(); return json({ error: "Invalid logout request." }, 400); }
        chunks.push(part.value);
      }
      const form = new URLSearchParams(await new Blob(chunks as BlobPart[]).text());
      const token = form.get("logout_token");
      if (!token || form.getAll("logout_token").length !== 1) return json({ error: "Invalid logout request." }, 400);
      let event: Awaited<ReturnType<CustomerOidc["verifyLogout"]>>;
      try { event = await provider().verifyLogout(token); }
      catch { return json({ error: "Logout could not be verified." }, 400); }
      await store.backchannel(event);
      return json({ success: true });
    }
    if (action === "logout-callback" && request.method === "GET") {
      const state = url.searchParams.get("state"), browser = readCookie(request, FLOW_COOKIE);
      if (!state || url.searchParams.getAll("state").length !== 1 || !browser || !await store.consume(state, browser, "logout"))
        return json({ error: "Sign-out return could not be verified." }, 400);
      return redirect("/book/catchment", [cookie(FLOW_COOKIE, "", 0)]);
    }
    return json({ error: "Unknown action." }, 404);
  } catch {
    if (action === "login" || action === "callback") return redirect("/book/catchment?account=failed");
    return json({ error: "Customer sign-in is temporarily unavailable." }, 503);
  }
}
