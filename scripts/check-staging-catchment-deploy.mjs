// Read-only validation of a locally supplied, sanitized Wrangler version view.
// This script never uploads or changes a Worker.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
assert(process.argv[2], "Supply the current staging version view JSON");
const version = JSON.parse(await readFile(process.argv[2], "utf8"));
const bindings = new Map(version.resources.bindings.map(b => [b.name, b.type]));
const required = {
  ASSETS: "assets", IMAGES: "images", STAGING_ACCESS_TOKEN: "secret_text",
  VEHICLE_BOOKINGS_STAGE: "durable_object_namespace", VMMS_VEHICLE_SERVICES_API: "service",
  VEHICLE_SERVICES_INTAKE_HMAC_SECRET: "secret_text", VEHICLE_SERVICES_INTAKE_KEY_ID: "secret_text",
};
for (const [name, type] of Object.entries(required))
  assert.equal(bindings.get(name), type, "Missing existing staging binding: " + name);
assert.fail("Deployment blocked until the exact deployed source, complete binding manifest, protected secrets and approved pilot resources are reproduced and reviewed.");
