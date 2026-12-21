// Test actual inline Designer JS with lightweight DOM/storage/canvas stubs.
// node tests/led-arm-profiles-host.cjs [path/to/index.html]
const fs=require("node:fs");
const vm=require("node:vm");
const assert=require("node:assert/strict");
const crypto=require("node:crypto").webcrypto;
const path=require("node:path");
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,"../index.html"),"utf8");
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const key="spiralight-designer-led-arm-profiles-v1";
const storage=new Map();
const downloads=[];
class Element {
 constructor(tag=""){this.tagName=tag;this.children=[];this.style={};this._value="";this.textContent="";this.disabled=false;this.hidden=false;}
 get value(){return this._value;}
 set value(v){this._value=String(v);}
 replaceChildren(...children){this.children=children;}
 append(...children){this.children.push(...children);}
 addEventListener(name,fn){this["on"+name]=fn;}
 setAttribute(){}
 remove(){}
 click(){if(this.tagName==="a")downloads.push(this);else if(this.onclick)this.onclick();}
 getContext(){return new Proxy({}, {get:(t,p)=>t[p]??(()=>{}),set:(t,p,v)=>(t[p]=v,true)});}
}
function start(){
 const elements=new Map(),stepButtons=[];
 for(const m of html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi)){
  const el=new Element(m[1]);const val=m[0].match(/\bvalue="([^"]*)"/);if(val)el.value=val[1];
  el.id=m[2];for(const attr of ["min","max"]){const v=m[0].match(new RegExp("\\b"+attr+'=\"([^\"]*)\"'));if(v)el[attr]=v[1];}
  elements.set(m[2],el);
 }
 for(const m of html.matchAll(/<button[^>]*data-field="([^"]+)"[^>]*data-delta="([^"]+)"/g)){
  const button=new Element("button");button.dataset={field:m[1],delta:m[2]};stepButtons.push(button);
 }
 for(const [id,value] of Object.entries({mode:"symmetry",conversionMethod:"indices",radius:380,s:5,r:3,exposure:20,startAngle:0,arm2Radius:500,compositionName:"New Composition"}))elements.get(id).value=value;
 const cx=vm.createContext({
  console,crypto,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
  document:{getElementById:id=>{if(!elements.has(id))throw Error("Unknown element "+id);return elements.get(id);},
    createElement:tag=>new Element(tag),querySelectorAll:selector=>selector==="button[data-field][data-delta]"?stepButtons:selector==='button[data-field="r"]'?stepButtons.filter(b=>b.dataset.field==="r"):[],body:new Element("body")},
  navigator:{},location:{},confirm:()=>true,setTimeout:()=>{},Blob:class{constructor(parts){this.data=parts.join("");}},
  URL:{createObjectURL:blob=>blob.data,revokeObjectURL:()=>{}}
 });
 vm.runInContext(script,cx);
 return {el:id=>elements.get(id),evaluate:code=>vm.runInContext(code,cx),select:(id,v)=>{elements.get(id).value=v;elements.get(id).onchange();},
  step:(field,delta)=>stepButtons.find(b=>b.dataset.field===field&&Number(b.dataset.delta)===delta).click(),
  enter(value){Object.entries(value).forEach(([id,value])=>{elements.get(id).value=value;});}};
}
const json=v=>JSON.parse(JSON.stringify(v));
const saved=()=>JSON.parse(storage.get(key));
const firmwareProfile={schemaVersion:1,type:"led-arm-profile",id:"12345678",name:"Firmware profile",ledCount:12,offsetMm:35,spacingMm:1000/72,masterBrightness:27};
const pattern=(name,count,index,offset)=>({schemaVersion:2,type:"pattern",name,designRadiusMm:380,exposureSeconds:30,
 referenceLedArm:{ledCount:count,offsetMm:offset,spacingMm:1000/60},
 motion:{mode:"symmetry",symmetry:3,revolutions:1,direction:"cw",offsetAngleDeg:0},
 leds:[{index,color:"#ff0000",brightness:25}],events:[{kind:"visual-path-color",ledIndex:index,position:.2,width:.1,color:"#0000ff",brightness:35,repeat:false}]});
(async()=>{
 let app=start();
 assert.equal(app.el("profile").value,"00000001");
 assert.equal(app.el("arm2Profile").value,"00000002");
 assert.equal(app.el("radius").value,"380");assert.equal(app.el("arm2Radius").value,"500");
 app.step("radius",10);app.step("radius",-1);assert.equal(app.el("radius").value,"389");
 app.step("arm2Radius",-10);app.step("arm2Radius",1);assert.equal(app.el("arm2Radius").value,"491");
 app.enter({radius:385.25,arm2Radius:342});
 app.el("saveRadiusToProfile").click();app.el("saveArm2RadiusToProfile").click();
 assert.equal(saved().profiles[0].mainRadiusMm,385.25);assert.equal(saved().profiles[1].mainRadiusMm,342);
 app=start();assert.equal(app.el("radius").value,"385.25");assert.equal(app.el("arm2Radius").value,"342");
 app.el("reset").click();assert.equal(app.el("radius").value,"385.25");
 app.enter({profileName:"Short 72 density",profileCount:12,profileOffset:35,profileDensity:72,profileBrightness:27,profileRadius:410});
 app.el("profileDensity").oninput();assert.equal(app.el("profileSpacing").textContent,"13.889 mm");
 app.el("saveProfile").click();
 let p=saved().profiles.find(p=>p.name==="Short 72 density");assert(p&&p.masterBrightness===27&&p.ledCount===12&&p.mainRadiusMm===410);
 app.select("profile",p.id);assert.equal(app.el("arm2Profile").value,"00000002");assert.equal(app.el("radius").value,"410");assert.equal(app.el("arm2Radius").value,"342");
 app.select("arm2Profile",p.id);assert.equal(app.el("arm2Radius").value,"410");
 app.enter({radius:420,arm2Radius:330});
 app.el("saveRadiusToProfile").click();assert.equal(app.el("arm2Radius").value,"330");assert.equal(saved().profiles.find(x=>x.id===p.id).mainRadiusMm,420);
 app.enter({profileDensity:60});app.el("saveProfile").click();
 assert(app.el("ledGeometry").textContent.includes("16.667")&&app.el("arm2Geometry").textContent.includes("16.667"));
 app.select("arm2Profile","00000002");
 app.el("duplicateProfile").click();
 const dup=saved().profiles.find(p=>p.name==="Short 72 density (2)");assert(dup&&dup.id!==p.id);
 app.el("deleteProfile").click();assert(!saved().profiles.some(p=>p.id===dup.id));
 app=start();assert.equal(app.el("profile").value,p.id);assert.equal(app.el("arm2Profile").value,"00000002");assert.equal(app.el("radius").value,"420");assert.equal(app.el("arm2Radius").value,"342");
 const importFile=async(id,value)=>app.el(id).onchange({target:{files:[{size:100,text:async()=>JSON.stringify(value)}],value:"file"}});
 await importFile("profileFile",[firmwareProfile]);assert.deepEqual(saved().profiles.find(p=>p.id===firmwareProfile.id),firmwareProfile);
 let before=saved();await importFile("profileFile",[firmwareProfile,{...firmwareProfile,ledCount:0}]);assert.deepEqual(saved(),before);
 await importFile("profileFile",[firmwareProfile]);assert.deepEqual(saved(),before);
 await importFile("profileFile",{...firmwareProfile,ledCount:14});
 assert(saved().profiles.find(p=>p.name==="Firmware profile (2)"&&p.ledCount===14));
 before=saved();await importFile("profileFile",{...firmwareProfile,ledCount:14});assert.deepEqual(saved(),before);
 app.select("manageProfile",firmwareProfile.id);
 app.el("exportProfile").click();assert.deepEqual(JSON.parse(downloads.at(-1).href),firmwareProfile);
 app.el("exportProfiles").click();assert.deepEqual(JSON.parse(downloads.at(-1).href),saved().profiles);
 const first=pattern("Saved pattern",20,15,50),second=pattern("Second",18,3,80);
 await importFile("importFile",first);assert.equal(app.el("exportV2").disabled,true);
 app.select("profile","00000001");assert.equal(app.el("radius").value,"385.25");
 await importFile("importFile",first);assert.deepEqual(json(app.evaluate("exportV2()")),first);
 await importFile("arm2File",second);assert.equal(app.el("arm2Radius").value,"380");app.el("editArm2").click();
 assert.equal(app.el("profile").value,"00000002");assert.equal(app.el("radius").value,"380");assert.equal(app.el("secondaryRadiusControls").hidden,true);
 app.select("profile",firmwareProfile.id);app.el("cancelArm2").click();
 assert.equal(app.el("profile").value,"00000001");assert.equal(app.el("arm2Profile").value,"00000002");assert.equal(app.el("radius").value,"380");assert.equal(app.el("arm2Radius").value,"380");
 app.el("editArm2").click();app.select("profile",firmwareProfile.id);app.el("applyArm2").click();
 assert.equal(app.el("profile").value,"00000001");assert.equal(app.el("arm2Profile").value,firmwareProfile.id);
 assert.deepEqual(saved().assignments,["00000001",firmwareProfile.id]);
 app.el("exportComposition").click();const comp=JSON.parse(downloads.at(-1).href);
 assert.equal(comp.arms[0].targetLedArm.ledCount,20);assert.equal(comp.arms[1].targetLedArm.ledCount,12);
 assert.deepEqual(comp.arms[0].pattern,first);assert.deepEqual(comp.arms[1].pattern.events,second.events);
 await importFile("compositionFile",comp);assert.equal(app.el("profile").value,"snapshot");assert.equal(app.el("arm2Profile").value,"snapshot");
 assert.deepEqual(saved().assignments,["00000001",firmwareProfile.id]);assert.deepEqual(json(app.evaluate("exportV2()")),first);
 // Legacy profile brightness defaults to firmware's 20%; no assignment overwritten.
 await importFile("profileFile",{...firmwareProfile,id:"98765432",name:"Legacy",masterBrightness:undefined});
 assert.equal(saved().profiles.find(p=>p.name==="Legacy").masterBrightness,20);
 await importFile("profileFile",{...firmwareProfile,mainRadiusMm:350});
 const updated=saved().profiles.find(p=>p.id===firmwareProfile.id);assert.equal(updated.mainRadiusMm,350);
 before=saved();await importFile("profileFile",firmwareProfile);assert.deepEqual(saved(),before);
 await importFile("profileFile",{...firmwareProfile,id:"abcdef12",name:"Invalid radius",mainRadiusMm:0});
 assert.deepEqual(saved(),before);
 await importFile("profileFile",{...firmwareProfile,id:"abcdef12",name:"Valid radius",mainRadiusMm:341.5});
 app.select("manageProfile","abcdef12");app.el("exportProfile").click();assert.equal(JSON.parse(downloads.at(-1).href).mainRadiusMm,341.5);
 // Deleting assigned profile retains current target geometry but removes the assignment.
 app.select("arm2Profile",firmwareProfile.id);const prev=app.evaluate("arm2Target.ledCount");
 app.select("manageProfile",firmwareProfile.id);app.el("deleteProfile").click();
 assert.equal(app.evaluate("arm2Target.ledCount"),prev);assert.equal(saved().assignments[1],null);
 // A 0.7.3 library without a radius migrates without losing definitions.
 storage.set(key,JSON.stringify({profiles:[firmwareProfile],assignments:[firmwareProfile.id,firmwareProfile.id]}));
 app=start();assert.equal(app.el("radius").value,"380");assert.equal(app.el("arm2Radius").value,"500");
 app.enter({radius:393,arm2Radius:343});app.el("saveRadiusToProfile").click();
 assert.equal(app.el("arm2Radius").value,"343");
 assert.equal(saved().profiles[0].mainRadiusMm,393);
 // Corrupt storage is not overwritten.
 storage.set(key,"bad-json");
 app=start();
 app.enter({profileName:"Could not overwrite",profileCount:12,profileOffset:35,profileDensity:72,profileBrightness:27});
 app.el("saveProfile").click();assert.equal(storage.get(key),"bad-json");
 assert(app.el("profileStatus").textContent.includes("Cannot read saved profiles"));
 console.log("Designer profile host regressions passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
