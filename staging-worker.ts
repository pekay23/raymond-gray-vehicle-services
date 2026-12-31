import handler from "vinext/server/fetch-handler";
import { stagingCatchment, type StagingCatchmentEnv } from "./src/lib/customer/staging-catchment";
type ExecutionContext = Parameters<typeof handler.fetch>[2];

type StagingEnv = StagingCatchmentEnv & { STAGING_ACCESS_TOKEN?: string; ASSETS: { fetch(request: Request): Promise<Response> } };

function denied(status = 404): Response {
  return new Response(null, {status, headers: {"cache-control":"no-store", "x-robots-tag":"noindex, nofollow"}});
}

async function authorized(request: Request, env: StagingEnv): Promise<boolean> {
  const expected = env.STAGING_ACCESS_TOKEN;
  const submitted = request.headers.get("x-rg-staging-token");
  if (!expected || !submitted || submitted.length > 256) return false;
  const enc = new TextEncoder();
  const [a,b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(expected)),crypto.subtle.digest("SHA-256", enc.encode(submitted))]);
  const aa = new Uint8Array(a), bb = new Uint8Array(b);
  let difference = 0;
  for (let i=0; i<aa.length; i++) difference |= aa[i] ^ bb[i];
  return difference === 0;
}

const stagingWorker = {
  async fetch(request: Request, env: StagingEnv, ctx: ExecutionContext): Promise<Response> {
    if (!(await authorized(request, env))) return denied();
    const path = new URL(request.url).pathname;
    const match = /^\/api\/catchment-v2\/(submission|tracking|approval|zone|invoice)$/.exec(path);
    if (match && request.method === "POST") return stagingCatchment(request, match[1], env);
    // Other staging APIs and writes remain blocked.
    if (!["GET","HEAD"].includes(request.method) || path === "/api" || path.startsWith("/api/")) return denied(405);
    const res = path.startsWith("/_next/static/") || /\/_next\/static\//.test(path)
      ? await env.ASSETS.fetch(request)
      : await handler.fetch(request, env, ctx);
    const headers = new Headers(res.headers);
    headers.set("cache-control", "private, no-store");
    headers.set("x-robots-tag", "noindex, nofollow");
    return new Response(res.body, {status:res.status, statusText:res.statusText, headers});
  },
};

export default stagingWorker;
