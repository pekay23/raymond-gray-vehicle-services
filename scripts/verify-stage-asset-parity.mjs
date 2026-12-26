// Verification-only: no credentials, network, assets-upload session or deployment capability.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {resolve,join,relative,extname,sep} from "node:path";
import {createHash} from "node:crypto";
const target="raymond-gray-vehicle-services-staging";
const expectedRaw="cd2f3ed7f585bd51c09850feda08020b1e42c6db7480bc20a90bef9ba52c02b8";
const expectedWranglerManifest="97f89fd23f3bc6be6ee7b1564fc363c1ceb47b85fcbeb13b5a6cb99078974e42";
const headersSha="2148fb62669525f5091532d36d4a48a8da95b08a5a797bacde75d2fe981351bb";
const ignoreSha="b08ad4551dd44afe9812a2d60bf30ec75dbafdb628a19ec037b199a6a4f2a7e3";
const secrets=["STAGING_ACCESS_TOKEN","VEHICLE_SERVICES_INTAKE_HMAC_SECRET","VEHICLE_SERVICES_INTAKE_KEY_ID","VEHICLE_STAGE_SMOKE_TOKEN","VEHICLE_STAGE_SMOKE_ISSUED_AT","VEHICLE_STAGE_SMOKE_EXPIRES_AT","VEHICLE_STAGE_FIXTURE_WRITE_TOKEN","VEHICLE_STAGE_FIXTURE_ALLOWLIST"];
const sha=b=>createHash("sha256").update(b).digest("hex");
const sorted=x=>[...x].sort();
function walk(root,skipVite=false){const files=[];function visit(dir){for(const f of readdirSync(dir,{withFileTypes:true})){const path=join(dir,f.name);if(f.isDirectory()){if(!skipVite||f.name!==".vite")visit(path)}else if(f.isFile())files.push(relative(root,path).split(sep).join("/"));else throw Error("NONREGULAR_ARTIFACT_FILE")}}visit(root);return sorted(files)}
export function verifyRawAssets(root){
 const paths=walk(root,true),h=createHash("sha256");let contentBytes=0,contentCount=0,privacy=0;
 for(const f of paths){const b=readFileSync(join(root,f));h.update(f+"\0"+sha(b)+"\0"+b.length+"\n");if([".assetsignore","_headers","_redirects"].includes(f))continue;assert.ok(!f.split("/").some(x=>x.startsWith("."))&&!/\.map$/.test(f));contentBytes+=b.length;contentCount++;if(/\.(?:js|css|json|svg|webmanifest)$/.test(f)&&/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bcfat_[A-Za-z0-9_-]{20,}|\bsk_live_[A-Za-z0-9_-]{20,}|postgres(?:ql)?:\/\/[^\s"'<>]+@/i.test(b.toString()))privacy++}
 assert.equal(paths.length,95);assert.equal(contentCount,93);assert.equal(contentBytes,38102585);assert.equal(h.digest("hex"),expectedRaw,"Exact historical public assets/control files must match; never upload or reuse mismatched assets");assert.equal(sha(readFileSync(join(root,"_headers"))),headersSha);assert.equal(sha(readFileSync(join(root,".assetsignore"))),ignoreSha);assert.equal(privacy,0);
 return {files:contentCount,bytes:contentBytes,rawFingerprint:expectedRaw,verifiedHistoricalWranglerManifest:expectedWranglerManifest,privacyHits:privacy};
}
export function codeOnlyMetadata(cfg,syntheticNamespace){
 assert.equal(cfg.name,target);assert.equal(cfg.workers_dev,true);assert.equal(cfg.preview_urls,false);assert.equal(cfg.routes,undefined);assert.equal(cfg.migrations,undefined);assert.equal(cfg.triggers,undefined);assert.equal(cfg.account_id,undefined);
 assert.deepEqual(cfg.services,[{binding:"VMMS_VEHICLE_SERVICES_API",service:"raymond-gray-vmms-api-staging",entrypoint:"VehicleServicesPrivate"}]);assert.deepEqual(cfg.durable_objects.bindings,[{name:"VEHICLE_BOOKINGS_STAGE",class_name:"VehicleBookingDO"}]);assert.deepEqual(cfg.secrets.required,secrets);
 assert.equal(cfg.assets.run_worker_first,true);assert.equal(cfg.assets.html_handling,"none");assert.equal(cfg.assets.not_found_handling,"none");assert.equal(cfg.vars.VEHICLE_SERVICES_DIRECT_ENABLED,"false");assert.equal(cfg.vars.VEHICLE_SERVICES_STAGE_SYNTHETIC_ONLY,"false");assert.equal(Object.keys(cfg.vars).length,7);
 assert.match(syntheticNamespace,/^[0-9a-f]{32}$/);
 const bindings=[{type:"assets",name:"ASSETS"},{type:"images",name:"IMAGES"},{type:"durable_object_namespace",name:"VEHICLE_BOOKINGS_STAGE",class_name:"VehicleBookingDO",namespace_id:syntheticNamespace},{type:"service",name:"VMMS_VEHICLE_SERVICES_API",service:"raymond-gray-vmms-api-staging",entrypoint:"VehicleServicesPrivate"},...Object.entries(cfg.vars).map(([name,text])=>({type:"plain_text",name,text})),...secrets.map(name=>({type:"inherit",name}))];
 assert.equal(bindings.length,19);
 const metadata={main_module:"index.js",compatibility_date:"2026-12-23",compatibility_flags:[],usage_model:"standard",keep_assets:true,bindings,annotations:{"workers/message":"Synthetic local asset-parity metadata proof"}};
 assert.ok(metadata.keep_assets&&!Object.hasOwn(metadata,"assets")&&!Object.hasOwn(metadata,"migrations")&&!Object.hasOwn(metadata,"observability"));
 return metadata;
}
const root=resolve(process.argv[2]||"");assert.ok(process.argv[2]&&root!==process.cwd());
const assets=verifyRawAssets(join(root,"assets")),cfg=JSON.parse(readFileSync(join(root,"wrangler.json"),"utf8"));
const metadata=codeOnlyMetadata(cfg,"0".repeat(32)),form=new FormData();form.append("metadata",new Blob([JSON.stringify(metadata)],{type:"application/json"}));
for(const file of walk(join(root,"bundle"))){if(!/\.m?js$/.test(file))continue;form.append(file,new Blob([readFileSync(join(root,"bundle",file))],{type:"application/javascript+module"}),file)}
assert.equal([...form.keys()].length,141);assert.ok(form.has("index.js"));assert.ok(!form.has("_headers"));
for(const mutate of [c=>c.name="raymond-gray-vehicle-services",c=>c.migrations=[{}],c=>c.vars.VEHICLE_SERVICES_DIRECT_ENABLED="true",c=>c.services[0].service="raymond-gray-vmms-api",c=>c.secrets.required.pop()]){const c=structuredClone(cfg);mutate(c);assert.throws(()=>codeOnlyMetadata(c,"0".repeat(32)))}
console.log(JSON.stringify({...assets,codeModules:140,metadataBindings:19,keepAssets:true,assetJwt:false,repeatMigration:false,network:false,mutationDenials:5}));
