"""Extend the isolated VMMS ledger proof with the real Vehicle Services gateway."""
import os
from pathlib import Path
import subprocess
import tempfile

vmms = Path(os.environ["VMMS_PROOF_ROOT"]).resolve()
source = (vmms / "scripts/catchment-ledger-workerd-proof.mjs").read_text()
source = source.replace("../apps/api/", (vmms / "apps/api").as_uri() + "/")
anchor = " await owner.query('UPDATE catchment_v2_identity_links SET revoked_at=now() WHERE id=$1',[link]);"
assert source.count(anchor) == 1
checks = """
 const gateway=await import(process.env.VMMS_VEHICLE_SERVICES_CANDIDATE+'/src/lib/catchment/v2-gateway.ts');
 const vsEnv={VMMS_CATCHMENT_V2_ENABLED:'true',VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED:'true',
  VMMS_ORIGIN:'https://vmms.example.test',VEHICLE_SERVICES_ORIGIN:'https://services.example.test',
  VMMS_V2_KEY_ID:'synthetic',VMMS_V2_HMAC_SECRET:secret};
 let subject='synthetic-sub';
 const deps={env:vsEnv,ready:true,quoteAcceptanceReady:true,
  identity:{async resolve(){return {subject,vehicleReferences:['synthetic-vehicle']};},
   async recordConsent(_link,d){return 'vehicle-services:'+d.deliveryId;}},
  fetcher:async(url,init)=>{
   const headers=new Headers(init.headers);
   headers.set('x-vmms-edge-to-api',token);headers.set('x-vmms-verified-client-ip','192.0.2.10');
   const r=await live.fetch('https://vmms-production-api.internal'+new URL(String(url)).pathname,
    {...init,headers:Object.fromEntries(headers.entries())});
   return new Response(await r.arrayBuffer(),{status:r.status,headers:Object.fromEntries(r.headers.entries())});
  }};
 const call=(action,body)=>gateway.handleV2(new Request('https://services.example.test/api/catchment-v2/'+action,{
  method:'POST',headers:{origin:vsEnv.VEHICLE_SERVICES_ORIGIN,'content-type':'application/json'},body:JSON.stringify(body)}),action,deps);
 const cmd={externalRequestId:external,deliveryId:randomUUID(),revision:1,vehicleReference:'synthetic-vehicle',
  service:'home',pickup:location,destination:null,condition:'Synthetic',destinationAgreement:false};
 assert.equal((await call('submission',{...cmd,customerSubject:'forged'})).status,400);
 assert.equal((await call('submission',{...cmd,vehicleReference:'other'})).status,403);
 const tracking={externalRequestId:external,deliveryId:randomUUID()};
 assert.equal((await call('tracking',tracking)).status,200);
 subject='other';assert.equal((await call('tracking',tracking)).status,403);subject='synthetic-sub';
 const decision={externalRequestId:external,deliveryId:randomUUID(),quoteId:null,disclosureDigest:null,decision:'callback',consent:true};
 const decisionResponse=await call('approval',decision);assert.equal(decisionResponse.status,200,await decisionResponse.clone().text());
 const receipt=await decisionResponse.json();
 assert.deepEqual(await (await call('approval',decision)).json(),receipt);
 assert.equal((await call('submission',{...cmd,revision:2})).status,200);
 assert.deepEqual(await (await call('approval',decision)).json(),receipt);
 assert.equal((await call('approval',{...decision,deliveryId:randomUUID(),quoteId:randomUUID(),
  disclosureDigest:'f'.repeat(64),decision:'accept'})).status,409);
"""
source = source.replace(anchor, checks + "\n" + anchor + """
 assert.equal((await call('tracking',tracking)).status,403);
 assert.equal((await call('approval',decision)).status,403);
 console.log('PASS Vehicle Services gateway through enabled Workerd, replay, revision and ownership denial');
""")
with tempfile.NamedTemporaryFile(mode="w", suffix=".mjs", prefix="rg-workerd-gateway-", delete=False) as f:
    f.write(source)
    path = Path(f.name)
try:
    subprocess.run([str(vmms / "apps/api/node_modules/.bin/tsx"), str(path)], cwd=vmms, check=True)
finally:
    path.unlink(missing_ok=True)
