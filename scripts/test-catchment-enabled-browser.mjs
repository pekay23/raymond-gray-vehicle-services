import { createServer } from "vite";
import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const base = "http://127.0.0.1:3198";
const server = await createServer({
  configFile: false, root: process.cwd(),
  resolve: { alias: [
    { find: /^next\/dynamic$/, replacement: resolve("tests/browser/next-dynamic.tsx") },
    { find: /^next\/link$/, replacement: resolve("tests/browser/next-link.tsx") },
    { find: "@", replacement: resolve("src") },
  ] },
  server: { host: "127.0.0.1", port: 3198, strictPort: true },
});
let browser;
const id = "00000000-0000-4000-8000-000000000001";
const quoteId = "00000000-0000-4000-8000-000000000003";
const quote = {
  id: quoteId, revision: 2, currency: "GHS", lines: [{ code: "synthetic-base", amountMinor: "1200" }],
  totalMinor: "1200", validUntil: "2099-01-01T00:00:00Z",
  details: { tariffVersionId: id, payer: "customer", entitlement: { applied: true, creditMinor: "200", status:"applied", coveredServices:["recovery"], excludedServices:["home"] },
    disclosure:{version:1,digest:"a".repeat(64),customerMayAccept:true,reason:"ready"},
    legs: [{ kind: "loaded", metres: "12000" }], safety: "reviewed", supplementary: true },
};
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport });
    const submissions = [], decisions = [];
    let receipt;
    let account = { configured: true, authenticated: false, vehicles: [] };
    let view = { contractVersion: 2, externalRequestId: id, requestId: id, state: "awaiting-approval", eligibility: "inbound-exception", quote };
    await context.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.hostname === "photon.komoot.io") return route.fulfill({ json: { features: [] } });
      if (url.origin !== base) return route.abort();
      if (url.pathname === "/api/auth/customer/session") return route.fulfill({ json: account });
      if (!url.pathname.startsWith("/api/catchment-v2/")) return route.continue();
      const action = url.pathname.split("/").at(-1), body = req.postDataJSON();
      if (action === "zone") return route.fulfill({ json: { contractVersion: 2, zoneId: id, revision: 1, reference: {lat: 5.6,lng: -0.2}, radiusMetres: 40000, method: "road", boundary: "review", boundaryToleranceMetres: 100, polygon: null, effectiveFrom: "2026-01-01T00:00:00Z", effectiveUntil: null } });
      if (action === "submission") {
        submissions.push(body);
        if (submissions.length === 1) return route.abort();
        return route.fulfill({ json: { ...view, externalRequestId: body.externalRequestId, state: "manual-review", eligibility: "manual-review", quote: null } });
      }
      if (action === "tracking") return route.fulfill({ json: view });
      if (action === "approval") {
        decisions.push(body);
        if (decisions.length === 1) { receipt = view; return route.abort(); }
        return route.fulfill({ json: decisions.length === 2 ? receipt : view });
      }
      if (action === "invoice") return route.fulfill({ json: { contractVersion: 2, invoiceId: quoteId, number: "SYN-1", currency: "GHS", totalMinor: "1200", contentSha256: "a".repeat(64) } });
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(base + "/tests/browser/index.html");
    await page.getByRole("combobox").selectOption("recovery");
    await page.getByLabel("Linked vehicle reference").fill("synthetic-vehicle");
    await page.getByRole("group", { name: "Pickup or service location" }).getByLabel("Address or landmark").fill("Synthetic pickup");
    await page.getByRole("group", { name: "Recovery destination" }).getByLabel("Address or landmark").fill("Synthetic destination");
    await page.getByLabel("I agree to the proposed destination for review.").check();
    await page.getByLabel("Vehicle condition and safety restrictions").fill("Synthetic condition");
    await page.getByRole("button", { name: "Submit for review" }).click();
    await page.getByRole("button", { name: "Retry the same request" }).click();
    await page.getByRole("button", { name: "Propose a revision" }).click();
    assert.deepEqual(submissions[0], submissions[1]);
    await page.getByLabel("I agree to the proposed destination for review.").check();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await page.getByRole("button", { name: "Propose a revision" }).waitFor();
    assert.equal(submissions[2].externalRequestId, submissions[0].externalRequestId);
    assert.equal(submissions[2].revision, 2);
    assert.notEqual(submissions[2].deliveryId, submissions[0].deliveryId);
    await page.goto(base + "/tests/browser/index.html?track=1");
    await page.getByRole("button", { name: "Check request" }).click();
    await page.getByText("Total GHS 12.00").waitFor();
    await page.getByText("Excluded services home").waitFor();
    view = { ...view, quote: { ...quote, details: { ...quote.details, payer: "insurer",
      disclosure: { ...quote.details.disclosure, customerMayAccept: false, reason: "insurer-approval-required" } } } };
    await page.getByRole("button", { name: "Check request" }).click();
    await page.getByText(/Insurer approval requires/).waitFor();
    assert.equal(await page.getByRole("button", { name: "Accept this quote" }).count(), 0);
    view = { ...view, quote: { ...quote, validUntil: "2000-01-01T00:00:00Z" } };
    await page.getByRole("button", { name: "Check request" }).click();
    await page.getByText("Total GHS 12.00").waitFor();
    assert.equal(await page.getByRole("button", { name: "Accept this quote" }).count(), 0);
    view = { ...view, quote };
    await page.getByRole("button", { name: "Check request" }).click();
    await page.getByRole("button", { name: "Accept this quote" }).waitFor();
    assert(await page.getByRole("button", { name: "Accept this quote" }).isDisabled());
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Accept this quote" }).click();
    await page.getByRole("button", { name: "Retry the same decision" }).waitFor();
    view = { ...view, state: "manual-review", quote: null };
    await page.reload();
    await page.getByRole("button", { name: "Retry the same decision" }).click();
    await page.getByText("Decision recorded for staff review.").waitFor();
    await page.getByText("Status manual-review").waitFor();
    assert.equal(await page.getByRole("button", { name: "Accept this quote" }).count(), 0);
    assert.deepEqual(decisions[0], decisions[1]);
    assert.equal(decisions[0].disclosureDigest, quote.details.disclosure.digest);
    view = { ...view, state: "awaiting-approval", quote };
    await page.getByRole("button", { name: "Check request" }).click();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Request callback" }).click();
    await page.waitForFunction(() => document.querySelector('[role="status"]')?.textContent?.includes("Decision recorded"));
    assert.deepEqual(decisions.map(d => d.decision), ["accept", "accept", "callback"]);
    view = { ...view, state: "manual-review", quote: null };
    await page.getByRole("button", { name: "Check request" }).click();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Request callback" }).click();
    await page.getByText("Decision recorded for staff review.").waitFor();
    assert.equal(decisions.at(-1).quoteId, null);
    assert.equal(decisions.at(-1).disclosureDigest, null);
    view = { ...view, state: "completed", quote: null };
    await page.getByRole("button", { name: "Check request" }).click();
    await page.getByLabel("Issued invoice ID").fill(quoteId);
    await page.getByRole("button", { name: "Check private invoice" }).click();
    await page.getByText(/Invoice SYN-1/).waitFor();
    await page.goto(base + "/tests/browser/index.html?account=1");
    const signIn = page.getByRole("link", { name: "Sign in to continue" });
    await signIn.waitFor();
    assert.match(await signIn.getAttribute("href"), /returnTo=%2Fbook%2Fcatchment/);
    assert(await page.getByRole("button", { name: "Submit for review" }).isDisabled());
    account = { configured: true, authenticated: true, vehicles: ["synthetic-vehicle"] };
    await page.reload();
    await page.getByRole("button", { name: "Sign out" }).waitFor();
    await page.getByLabel("Linked vehicle reference").selectOption("synthetic-vehicle");
    account = { ...account, vehicles: [] };
    await page.reload();
    await page.getByText(/No verified vehicle is linked/).waitFor();
    assert(await page.getByRole("button", { name: "Submit for review" }).isDisabled());
    await context.close();
    console.log("PASS synthetic enabled journey, retry, revision, quote, approval, callback and invoice", viewport.width);
  }
} finally { await browser?.close(); await server.close(); }
