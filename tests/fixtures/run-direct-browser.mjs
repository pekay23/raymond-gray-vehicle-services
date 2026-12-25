// Start isolated Next webpack on 127.0.0.1:3018 with VEHICLE_SERVICES_DIRECT_ENABLED=true.
// Every non-loopback request is blocked except synthetic geocoder fulfillment.
import assert from "node:assert/strict";
const { chromium }=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{for(const [width,height] of [[1440,900],[390,844]]){
 const ctx=await browser.newContext({viewport:{width,height},geolocation:{latitude:5.5,longitude:-0.2},permissions:["geolocation"]});
 const payloads=[];await ctx.route("**/*",async route=>{const u=new URL(route.request().url());if(u.origin==="http://127.0.0.1:3018"){if(u.pathname==="/api/booking"){payloads.push(route.request().postData());return route.fulfill({status:payloads.length===1?502:200,contentType:"application/json",body:JSON.stringify(payloads.length===1?{outcome:"unknown"}:{persisted:true,bookingReference:"RGVS-123456789012"})})}return route.continue()}if(u.hostname==="photon.komoot.io")return route.fulfill({contentType:"application/json",body:JSON.stringify({features:[{geometry:{coordinates:[-.2,5.5]},properties:{name:"Synthetic fixture location"}}]})});return route.abort()});
 const page=await ctx.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const response=await page.goto("http://127.0.0.1:3018/book?journey=service");assert.equal(response.status(),200);await page.getByLabel(/Servicing package/).selectOption("A1");await page.getByLabel(/^Make /).fill("Synthetic");await page.getByLabel(/^Model /).fill("Fixture");await page.getByLabel(/^Registration /).fill("TEST");await page.getByLabel("Attendance setting").selectOption("on_site");
 if(width===1440){await page.getByRole("button",{name:"My Location"}).click();await page.waitForTimeout(600)}else{await page.getByPlaceholder("Search for a location...").fill("Synthetic manual address");await page.getByRole("button",{name:"Use typed address (no map pin)"}).click()}
 await page.getByLabel(/Describe the service need/).fill("Synthetic fixture only");await page.getByLabel(/Full name/).fill("Synthetic");await page.getByLabel(/WhatsApp \/ phone number/).fill("0000000000");await page.getByLabel("Email (optional)",{exact:true}).fill("Fixture@Example.invalid");await page.getByLabel(/I understand this submits/).check();
 const metrics=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,location:!!document.querySelector('input[placeholder="Search for a location..."]'),font:getComputedStyle(document.body).fontFamily}));
 assert.equal(metrics.overflow,false);assert.ok(metrics.location);
 await page.getByRole("button",{name:"Submit request"}).click();await page.getByRole("button",{name:"Retry the same request"}).waitFor();await page.reload();await page.getByRole("button",{name:"Retry the same request"}).click();await page.getByText("Booking request received").waitFor();
 assert.equal(payloads.length,2);assert.equal(payloads[0],payloads[1]);const payload=JSON.parse(payloads[0]);assert.equal(payload.trackingToken.length,43);assert.equal(payload.email,"Fixture@Example.invalid");assert.ok(payload.location);assert.ok(!payload.bookingReference);assert.equal(await page.evaluate(()=>sessionStorage.getItem("rg_vehicle_request_pending_v3")),null);
 await page.reload();await page.getByText("Booking request received").waitFor();assert.ok(await page.getByText("RGVS-123456789012").isVisible());assert.equal(errors.length,0);
 console.log(width,height,"responsive local booking/location + loss/reload exact retry + confirmed receipt reload passed",metrics);
 await ctx.close();
}}finally{await browser.close()}
