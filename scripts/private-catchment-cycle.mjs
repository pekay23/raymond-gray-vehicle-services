import {Miniflare} from 'miniflare';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export async function cycle(connectionString, vmmsBundle) {
 const localDb=new URL(connectionString);localDb.password='synthetic';connectionString=localDb.toString();
 const root=fileURLToPath(new URL('../',import.meta.url));
 const vmms=readFileSync(vmmsBundle,'utf8');
 const vs=readFileSync(process.env.RG_VS_PROOF_BUNDLE ?? '/tmp/rg-vs-proof-bundle/catchment-proof-worker.js','utf8');
 const wrapper=`import original from './original.js';
 import {WorkerEntrypoint} from 'cloudflare:workers';
 export default {fetch(r,e,c){return original.fetch(r,e,c)}};
 export class Caller extends WorkerEntrypoint {async run(){if(!this.env.VS_CATCHMENT_PROOF)return {status:"binding-removed"};return this.env.VS_CATCHMENT_PROOF.run()}}`;
 const driver=`export default {async fetch(r,e){return Response.json(await e.CALLER.run())}}`;
 const manifest=(main,modules)=>({mainModule:main,modulesRoot:process.cwd(),modules:Object.fromEntries(Object.entries(modules).map(([k,contents])=>[k,{type:'esm',contents}]))});
 const txt=value=>({type:'text',value}), svc=(worker,entrypoint)=>({type:'worker',worker,...(entrypoint?{exportName:entrypoint}:{})});
 const opts={compatibilityDate:'2026-12-23',compatibilityFlags:['nodejs_compat','enable_nodejs_http_server_modules']};
 const mf=new Miniflare({host:'127.0.0.1',port:0,workers:[
  {config:{...opts,name:'vmms',manifest:manifest('wrapper.js',{'wrapper.js':wrapper,'original.js':vmms}),
   env:{EMPLOYEE_STAGE_DB:{type:'hyperdrive',id:'00000000000000000000000000000000',dev:{remote:false,connectionString}},
    VMMS_CATCHMENT_STAGE_ENABLED:txt('synthetic-only'),VMMS_CATCHMENT_STAGE_FROM:txt(new Date(Date.now()-1000).toISOString()),
    VMMS_CATCHMENT_STAGE_UNTIL:txt(new Date(Date.now()+300000).toISOString()),VMMS_CATCHMENT_STAGE_HMAC_SECRET:txt('synthetic-stage-proof-'.repeat(4)),
    VS_CATCHMENT_PROOF:svc('vs','SyntheticCatchmentProof')}}},
  {config:{...opts,name:'vs',manifest:manifest('vs.js',{'vs.js':vs}),
   env:{STAGING_CUSTOMER_DB:{type:'d1',id:'00000000-0000-4000-8000-000000000001'},
    STAGING_CATCHMENT_SYNTHETIC_ENABLED:txt('true'),STAGING_CATCHMENT_KEY_ID:txt('rg-catchment-pilot-v2'),
    STAGING_CATCHMENT_ORIGIN:txt('https://raymond-gray-vehicle-services-staging.example.workers.dev'),
    STAGING_CATCHMENT_HMAC_SECRET:txt('synthetic-stage-proof-'.repeat(4)),STAGING_SYNTHETIC_SESSION_TOKEN:txt('a'.repeat(64)),
    STAGING_VMMS:svc('vmms')}}},
  {config:{...opts,name:'driver',manifest:manifest('driver.js',{'driver.js':driver}),env:{CALLER:svc('vmms','Caller')}}}
 ]});
 try {
  await mf.ready;
  const db=await mf.getD1Database('STAGING_CUSTOMER_DB','vs');
  for(const file of ['migrations/customer/0001_customer_sessions.sql','migrations/staging/0001_synthetic_budget.sql','migrations/staging/0002_proof_run.sql'])
   for(const statement of readFileSync(root+'/'+file,'utf8').split('\n').filter(x=>!x.trim().startsWith('--')).join('\n').split(/;\s*(?=CREATE|PRAGMA|$)/))
    if(statement.trim()) await db.prepare(statement).run();
  const hash=createHash('sha256').update('a'.repeat(64)).digest('hex');
  const t=Math.floor(Date.now()/1000);
  await db.prepare('INSERT INTO customer_links VALUES(?,?,?,?,?,1,1)').bind('pilot','https://auth.raymond-gray.org/api/auth','synthetic-sub','rg-catchment-pilot-customer-20261231','synthetic-evidence').run();
  await db.prepare('INSERT INTO customer_vehicle_links VALUES(?,?,?,1)').bind('pilot','rg-catchment-pilot-vehicle-20261231','synthetic-evidence').run();
  await db.prepare('INSERT INTO customer_sessions(token_hash,customer_id,link_version,provider_sid,created_at,expires_at) VALUES(?,?,1,?,?,?)').bind(hash,'pilot','synthetic-sid',t,t+300).run();
  await db.prepare("INSERT INTO staging_catchment_budget VALUES('catchment-synthetic-v2',?,?,0)").bind(t-1,t+300).run();
  await db.prepare("INSERT INTO staging_proof_run VALUES('catchment-synthetic-v2','ready',NULL)").run();
  const driver=await mf.getWorker('driver');
  const result=await (await driver.fetch('https://local.invalid')).json();
  console.log('RPC RESULT',JSON.stringify(result));
  assert.equal(result.verdict,'passed');
  assert.equal((await (await driver.fetch('https://local.invalid')).json()).status,'unavailable');
  assert.equal((await db.prepare('SELECT used FROM staging_catchment_budget').first()).used,5);
  await db.prepare("UPDATE customer_links SET active=0,evidence_reference='revoked' WHERE id='pilot'").run();
  assert.equal((await (await driver.fetch('https://local.invalid')).json()).status,'unavailable');
  console.log('PASS local named RPC cycle, five signed probes, one-shot denial');
 } finally {await mf.dispose();}
 const removed=new Miniflare({host:'127.0.0.1',port:0,workers:[
  {config:{...opts,name:'vmms',manifest:manifest('wrapper.js',{'wrapper.js':wrapper,'original.js':vmms}),env:{}}},
  {config:{...opts,name:'driver',manifest:manifest('driver.js',{'driver.js':driver}),env:{CALLER:svc('vmms','Caller')}}}
 ]});
 try {
  await removed.ready;
  const driverWorker=await removed.getWorker('driver');
  assert.equal((await (await driverWorker.fetch('https://local.invalid')).json()).status,'binding-removed');
  console.log('PASS removed caller binding denies subsequent RPC');
 } finally {await removed.dispose();}
}
