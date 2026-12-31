import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const port = 3197;
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"], {
  env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1", VMMS_CATCHMENT_V2_ENABLED: "false", VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED: "false" },
  stdio: ["ignore", "pipe", "pipe"],
});
let logs = "";
server.stdout.on("data", x => { logs += x; });
server.stderr.on("data", x => { logs += x; });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(logs);
    try { ready = (await fetch(base)).ok; } catch {}
    if (ready) break;
    await new Promise(r => setTimeout(r, 200));
  }
  assert(ready, logs);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-background-networking"] });
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport });
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === base) return route.continue();
      if (url.hostname === "photon.komoot.io") return route.fulfill({ json: { features: [
        { geometry: { coordinates: [2, 1] }, properties: { name: "Synthetic place", country: "Test" } },
      ] } });
      // All external map tiles, analytics and other traffic are blocked.
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.locator('a[href="/book/catchment"]').first().click();
    await page.getByRole("heading", { name: "Local vehicle assistance" }).waitFor();
    assert(await page.getByRole("button", { name: "Submit for review" }).isDisabled());
    await page.getByRole("combobox").first().selectOption("recovery");
    assert.equal(await page.getByLabel("Linked vehicle reference").locator("option").count(), 1);
    const pickup = page.getByRole("group", { name: "Pickup or service location" });
    await pickup.getByLabel("Address or landmark").fill("Synthetic place");
    await pickup.getByRole("button", { name: "Find address" }).click();
    await pickup.getByRole("button", { name: /Synthetic place/ }).click();
    await pickup.getByLabel("Correct the address for this pin").fill("Synthetic corrected pin");
    const destination = page.getByRole("group", { name: "Recovery destination" });
    await destination.getByLabel("Address or landmark").fill("Synthetic manual destination");
    await page.getByLabel("I agree to the proposed destination for review.").check();
    await page.getByLabel("Vehicle condition and safety restrictions").fill("Synthetic condition");
    assert(await page.getByRole("button", { name: "Submit for review" }).isDisabled());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const status = await page.evaluate(async () => (await fetch("/api/catchment-v2/submission", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    })).status);
    assert.equal(status, 503);
    await page.getByRole("link", { name: "Track an existing request privately" }).click();
    await page.getByRole("heading", { name: "Private request tracking" }).waitFor();
    assert(await page.getByRole("button", { name: "Check request" }).isDisabled());
    await context.close();
    console.log(`PASS ${viewport.width}×${viewport.height} actual navigation, map search, correction, manual address, gated submit and tracking`);
  }
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
