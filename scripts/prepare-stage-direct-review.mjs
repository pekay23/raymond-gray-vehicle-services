// REVIEW ONLY: prepare an isolated bundle for Wrangler --dry-run, never deploy.
import {readFile,mkdir,readdir,cp,writeFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import assert from "node:assert/strict";
const destination=resolve(process.argv[2]||"");
assert.ok(process.argv[2]&&destination!==process.cwd());
const source=resolve(".cloudflare/output/v1/workers/default"),cssDir=join(source,"assets/_next/static/css"),candidates=[];
for(const file of await readdir(cssDir)){if(!/^[A-Za-z0-9_-]+\.css$/.test(file))continue;const css=await readFile(join(cssDir,file),"utf8");if(css.includes("tailwindcss")&&css.includes(".hidden{display:none}")&&css.includes(".flex{display:flex}")&&css.includes("--rg-ink"))candidates.push(file)}
assert.equal(candidates.length,1,"Unique compiled actual Tailwind root CSS required");
const config=JSON.parse(await readFile("wrangler.stage-direct.review.json","utf8"));
assert.equal(config.name,"raymond-gray-vehicle-services-staging");
assert.equal(config.preview_urls,false);assert.equal(config.workers_dev,true);assert.equal(config.routes,undefined);
assert.deepEqual(config.services,[{binding:"VMMS_VEHICLE_SERVICES_API",service:"raymond-gray-vmms-api-staging",entrypoint:"VehicleServicesPrivate"}]);
assert.deepEqual(config.durable_objects.bindings,[{name:"VEHICLE_BOOKINGS_STAGE",class_name:"VehicleBookingDO"}]);
assert.equal(config.migrations,undefined,"No repeat migration: existing namespace must be preserved");
assert.deepEqual(config.secrets.required,["STAGING_ACCESS_TOKEN","VEHICLE_SERVICES_INTAKE_HMAC_SECRET","VEHICLE_SERVICES_INTAKE_KEY_ID","VEHICLE_STAGE_SMOKE_TOKEN","VEHICLE_STAGE_SMOKE_ISSUED_AT","VEHICLE_STAGE_SMOKE_EXPIRES_AT","VEHICLE_STAGE_FIXTURE_WRITE_TOKEN","VEHICLE_STAGE_FIXTURE_ALLOWLIST"]);

assert.equal(config.vars.VEHICLE_SERVICES_DIRECT_ENABLED,"false");assert.equal(config.vars.VEHICLE_SERVICES_STAGE_SYNTHETIC_ONLY,"false");
assert.equal(config.observability.enabled,false);assert.equal(config.assets.run_worker_first,true);
config.main="bundle/index.js";config.base_dir="bundle";config.assets.directory="assets";config.vars.RG_GLOBAL_CSS_PATH="/_next/static/css/"+candidates[0];
await mkdir(destination,{recursive:false});await cp(join(source,"bundle"),join(destination,"bundle"),{recursive:true});await cp(join(source,"assets"),join(destination,"assets"),{recursive:true});await writeFile(join(destination,"wrangler.json"),JSON.stringify(config,null,2)+"\n");
console.log("Verified stage-only target, named API stage binding, existing SQLite class without repeat migration, disabled feature controls and actual CSS asset.");
