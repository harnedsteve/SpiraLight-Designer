// Run against a local server serving the Designer directory:
// node tests/led-arm-profiles.cjs http://127.0.0.1:8765/index.html
// Requires Playwright and Chromium (use CHROMIUM_PATH for system Chromium).
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const url=process.argv[2]||"http://127.0.0.1:8765/index.html";
const storageKey="spiralight-designer-led-arm-profiles-v1";
const fixture=(name,id,count=12,offset=35,density=72,masterBrightness=27)=>({
 schemaVersion:1,type:"led-arm-profile",id,name,ledCount:count,offsetMm:offset,spacingMm:1000/density,masterBrightness
});
const pattern=(name,ledCount,index,offset,density)=>({
 schemaVersion:2,type:"pattern",name,designRadiusMm:380,referenceLedArm:{ledCount,offsetMm:offset,spacingMm:1000/density},
 motion:{mode:"symmetry",symmetry:3,revolutions:1,direction:"cw",offsetAngleDeg:0},
 exposureSeconds:30,leds:[{index,color:"#ff0000",brightness:25}],
 events:[{kind:"visual-path-color",ledIndex:index,position:.2,width:.1,color:"#0000ff",brightness:35,repeat:false}]
});
const file=(value,name)=>({name,mimeType:"application/json",buffer:Buffer.from(JSON.stringify(value))});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("dialog",d=>d.accept());
  await page.goto(url);
  const val=id=>page.locator("#"+id).inputValue();
  const store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),storageKey);
  assert.equal(await val("profile"),"00000001");
  assert.equal(await val("arm2Profile"),"00000002");
  assert.equal(await val("radius"),"380");assert.equal(await val("arm2Radius"),"500");
  await page.locator('button[data-field="radius"][data-delta="10"]').click();
  await page.locator('button[data-field="arm2Radius"][data-delta="-10"]').click();
  assert.equal(await val("radius"),"390");assert.equal(await val("arm2Radius"),"490");
  await page.locator("#radius").fill("380");await page.locator("#saveRadiusToProfile").click();
  await page.locator("#arm2Radius").fill("342");await page.locator("#saveArm2RadiusToProfile").click();
  await page.reload();assert.equal(await val("radius"),"380");assert.equal(await val("arm2Radius"),"342");
  assert.equal(await page.locator("#profile option").count(),2);
  await page.locator("#profileManager summary").click();
  await page.locator("#profileName").fill("Short 72 density");
  await page.locator("#profileCount").fill("12");await page.locator("#profileOffset").fill("35");
  await page.locator("#profileDensity").fill("72");await page.locator("#profileBrightness").fill("27");
  assert.equal(await page.locator("#profileSpacing").textContent(),"13.889 mm");
  await page.locator("#saveProfile").click();
  let data=await store(),custom=data.profiles.find(x=>x.name==="Short 72 density");
  assert(custom&&custom.ledCount===12&&custom.masterBrightness===27&&Math.abs(custom.spacingMm-1000/72)<1e-10);
  await page.locator("#profile").selectOption(custom.id);
  assert.equal(await val("arm2Profile"),"00000002");
  assert((await page.locator("#ledGeometry").textContent()).includes("12 LEDs"));
  await page.locator("#arm2Profile").selectOption(custom.id);
  await page.locator("#profileDensity").fill("60");await page.locator("#saveProfile").click();
  assert((await page.locator("#ledGeometry").textContent()).includes("16.667"));
  assert((await page.locator("#arm2Geometry").textContent()).includes("16.667"));
  await page.locator("#arm2Profile").selectOption("00000002");
  await page.locator("#duplicateProfile").click();
  data=await store();const dup=data.profiles.find(x=>x.name==="Short 72 density (2)");
  assert(dup&&dup.id!==custom.id&&dup.ledCount===12);
  await page.locator("#deleteProfile").click();
  assert(!(await store()).profiles.some(x=>x.id===dup.id));
  await page.reload();assert.equal(await val("profile"),custom.id);assert.equal(await val("arm2Profile"),"00000002");
  await page.locator("#profileManager summary").click();
  const imported=fixture("Firmware profile","12345678");
  await page.locator("#profileFile").setInputFiles(file([imported],"profiles.json"));
  await page.waitForFunction(()=>document.querySelector("#profileStatus").textContent.includes("Imported 1"));
  assert.deepEqual((await store()).profiles.find(x=>x.id===imported.id),imported);
  const before=await store();
  await page.locator("#profileFile").setInputFiles(file([imported,{...imported,ledCount:0}],"invalid.json"));
  await page.waitForFunction(()=>document.querySelector("#profileStatus").textContent.includes("Cannot import"));
  assert.deepEqual(await store(),before);
  await page.locator("#profileFile").setInputFiles(file([imported],"identical.json"));
  await page.waitForFunction(()=>document.querySelector("#profileStatus").textContent.includes("Imported 0"));
  await page.locator("#profileFile").setInputFiles(file({...imported,ledCount:14},"conflict.json"));
  await page.waitForFunction(()=>document.querySelector("#profileStatus").textContent.includes("1 renamed"));
  data=await store();assert(data.profiles.find(x=>x.name==="Firmware profile (2)"&&x.ledCount===14));
  await page.locator("#profileFile").setInputFiles(file({...imported,ledCount:14},"conflict-again.json"));
  await page.waitForFunction(()=>document.querySelector("#profileStatus").textContent.includes("Imported 0"));
  assert.deepEqual(await store(),data);
  await page.locator("#manageProfile").selectOption(imported.id);
  const d1=page.waitForEvent("download");await page.locator("#exportProfile").click();
  assert.deepEqual(JSON.parse(await fs.readFile(await (await d1).path(),"utf8")),imported);
  const d2=page.waitForEvent("download");await page.locator("#exportProfiles").click();
  assert.deepEqual(JSON.parse(await fs.readFile(await (await d2).path(),"utf8")),(await store()).profiles);
  // Compatibility: changing hardware does not silently delete LEDs or rewrite imported events/reference.
  const p=pattern("Saved pattern",20,15,50,60);
  await page.locator("#importFile").setInputFiles(file(p,"pattern.json"));
  await page.waitForFunction(()=>document.querySelector("#name").value==="Saved pattern");
  assert.equal(await page.locator("#exportV2").isDisabled(),true);
  await page.locator("#profile").selectOption("00000001");
  const p1=await page.evaluate(()=>exportV2());
  assert.deepEqual(p1,p);
  const p2=pattern("Second",18,3,80,60);
  await page.locator("#arm2File").setInputFiles(file(p2,"second.json"));
  await page.waitForFunction(()=>document.querySelector("#arm2Status").textContent.includes("Second"));
  await page.locator("#editArm2").click();
  assert.equal(await val("profile"),"00000002");
  await page.locator("#profile").selectOption(imported.id);
  await page.locator("#cancelArm2").click();
  assert.equal(await val("profile"),"00000001");assert.equal(await val("arm2Profile"),"00000002");
  await page.locator("#editArm2").click();await page.locator("#profile").selectOption(imported.id);
  await page.locator("#applyArm2").click();
  assert.equal(await val("profile"),"00000001");assert.equal(await val("arm2Profile"),imported.id);
  assert.deepEqual((await store()).assignments,["00000001",imported.id]);
  const d3=page.waitForEvent("download");await page.locator("#exportComposition").click();
  const comp=JSON.parse(await fs.readFile(await (await d3).path(),"utf8"));
  assert.equal(comp.arms[0].targetLedArm.ledCount,20);assert.equal(comp.arms[1].targetLedArm.ledCount,12);
  assert.deepEqual(comp.arms[0].pattern,p);assert.deepEqual(comp.arms[1].pattern.events,p2.events);
  await page.locator("#compositionFile").setInputFiles(file(comp,"composition.json"));
  await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Composition loaded"));
  assert.equal(await val("profile"),"snapshot");assert.equal(await val("arm2Profile"),"snapshot");
  assert.deepEqual((await store()).assignments,["00000001",imported.id]);
  assert.deepEqual(await page.evaluate(()=>exportV2()),p);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"phone width overflow");
  assert.deepEqual(errors,[]);
  console.log("Designer profile CRUD, persistence, assignment, geometry, JSON round-trip and composition regression passed.");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
