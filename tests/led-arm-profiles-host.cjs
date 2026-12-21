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
 constructor(tag=""){this.tagName=tag;this.children=[];this.style={};this._value="";this.textContent="";this.disabled=false;this.hidden=false;this.dataset={};this.classList={contains:c=>this.className===c,toggle:()=>{}};this.checked=false;}
 get value(){return this._value;}
 set value(v){this._value=String(v);}
 replaceChildren(...children){this.children=[];this.append(...children);if(this.tagName==="select")this.value=children[0]?.value??"";}
 append(...children){this.children.push(...children);for(const child of children){if(child instanceof Element){child.parentNode=this;child.parentElement=this;}}if(this.tagName==="select"&&!this.value)this.value=children[0]?.value??"";}
 insertBefore(child,before){this.append(child);}
 querySelectorAll(selector){return selector==="[data-time]"?this.children.flatMap(c=>(c.children||[]).filter(n=>n.dataset&&"time" in n.dataset)):[];}
 get valueAsNumber(){return Number(this.value);}
 getBoundingClientRect(){return {left:0,top:0,width:600,height:600};}
 setPointerCapture(){}
 dispatchEvent(event){this["on"+event.type]?.({target:this});}
 scrollIntoView(){}
 addEventListener(name,fn){this["on"+name]=fn;}
 setAttribute(name,value){(this.attrs??={})[name]=String(value);}
 remove(){}
 click(){if(this.tagName==="a")downloads.push(this);else if(this.onclick)this.onclick();}
 getContext(){
  if(!this.context)this.context=new Proxy({strokes:[],clearRect(){this.strokes=[];},beginPath(){this.first=null;},moveTo(x,y){this.first=[x,y];},stroke(){this.strokes.push({start:this.first,color:this.strokeStyle,alpha:this.globalAlpha});},drawImage(source){this.lastImage=source;}}, {get:(t,p)=>t[p]??(()=>{}),set:(t,p,v)=>(t[p]=v,true)});
  return this.context;
 }
}
function start(){
 const elements=new Map(),stepButtons=[];
 for(const m of html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi)){
  const el=new Element(m[1]);const val=m[0].match(/\bvalue="([^"]*)"/);if(val)el.value=val[1];
  el.id=m[2];new Element("div").append(el);el.hidden=/\bhidden\b/.test(m[0]);el.checked=/\bchecked\b/.test(m[0]);for(const attr of ["min","max"]){const v=m[0].match(new RegExp("\\b"+attr+'=\"([^\"]*)\"'));if(v)el[attr]=v[1];}
  elements.set(m[2],el);
 }
 for(const m of html.matchAll(/<button[^>]*data-field="([^"]+)"[^>]*data-delta="([^"]+)"/g)){
  const button=new Element("button");button.dataset={field:m[1],delta:m[2]};stepButtons.push(button);
 }
 for(const [id,value] of Object.entries({mode:"symmetry",conversionMethod:"indices",radius:380,s:5,r:3,exposure:20,startAngle:0,arm2Radius:500,compositionName:"New Composition",timelineSegments:5,effectType:"visual-path-color"}))elements.get(id).value=value;
 const cx=vm.createContext({
  console,crypto,TextEncoder,Option:class extends Element{constructor(label,value){super("option");this.textContent=label;this.value=value;}},Event:class{constructor(type){this.type=type;}},matchMedia:()=>({matches:false}),requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
  document:{getElementById:id=>{if(!elements.has(id))throw Error("Unknown element "+id);return elements.get(id);},
    createElement:tag=>new Element(tag),querySelectorAll:selector=>selector==="button[data-field][data-delta]"?stepButtons:selector==='button[data-field="r"]'?stepButtons.filter(b=>b.dataset.field==="r"):[],body:new Element("body"),documentElement:new Element("html")},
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
 // Effects parity: each of the five event kinds is accepted without rewriting.
 const allEffects=[
  {kind:"visual-path-color",ledIndex:1,position:.1,width:.1,color:"#aabbcc",brightness:45,repeat:false,fade:25},
  {kind:"visual-path-gradient",ledIndex:1,position:.3,width:.12,color:"#ff0000",brightness:20,repeat:false,endColor:"#00ff00",endBrightness:80,middleColor:"#0000ff",middlePosition:30},
  {kind:"visual-path-flash",ledIndex:1,position:.6,width:.2,color:"#ffffff",brightness:70,repeat:false,flashCount:4,flashDuty:30},
  {kind:"visual-path-pulse",ledIndex:1,position:.9,width:.1,color:"#000000",brightness:90,repeat:false},
  {kind:"exposure-color-timeline",ledIndex:1,stops:[{position:0,color:"#ff0000",brightness:0},{position:1,color:"#0000ff",brightness:60}],offset:.1,closureFade:15}
 ];
 const ep={...pattern("Effects",20,1,50),events:allEffects};
 await importFile("importFile",ep);
 assert.deepEqual(json(app.evaluate("exportV2()")).events,allEffects);
 assert.equal(app.el("effectStatus").textContent.startsWith("5 / 256"),true);
 app.select("effectSelect","1");assert.equal(app.el("effectType").value,"visual-path-gradient");
 app.el("effectBrightness").value=33;app.el("effectBrightness").oninput();
 assert.equal(app.evaluate("preservedEvents[1].brightness"),33);
 assert.equal(app.evaluate("preservedEvents[0].brightness"),45);
 const originalEvents=json(app.evaluate("exportV2().events"));
 // Both arms can use the same LED index, but their event arrays remain independent.
 const ep2={...pattern("Effects secondary",12,1,35),events:[{...allEffects[0],color:"#ffff00"}]};
 await importFile("arm2File",ep2);
 app.el("editArm2").click();app.select("effectSelect","0");
 app.el("effectColor").value="#abcdef";app.el("effectColor").oninput();
 app.el("cancelArm2").click();assert.deepEqual(json(app.evaluate("exportV2().events")),originalEvents);
 assert.deepEqual(json(app.evaluate("arm2Pattern.events")),ep2.events);
 app.el("editArm2").click();app.select("effectSelect","0");
 app.el("effectColor").value="#abcdef";app.el("effectColor").oninput();
 app.el("applyArm2").click();assert.deepEqual(json(app.evaluate("exportV2().events")),originalEvents);
 assert.equal(app.evaluate("arm2Pattern.events[0].color"),"#abcdef");
 app.el("exportComposition").click();
 const effectComp=JSON.parse(downloads.at(-1).href);
 assert.deepEqual(effectComp.arms[0].pattern.events,originalEvents);
 assert.equal(effectComp.arms[1].pattern.events[0].color,"#abcdef");
 await importFile("compositionFile",effectComp);assert.deepEqual(json(app.evaluate("exportV2().events")),originalEvents);
 // Moving an LED index moves its path and timeline events; geometry selection never remaps them.
 app.evaluate("moveLedEffects(1,2);leds[0].index=2;renderLEDs();draw()");
 assert(app.evaluate("preservedEvents.every(e=>e.ledIndex===2)"));
 app.el("add").click();app.evaluate("removeLedEffects(2);leds=leds.filter(l=>l.index!==2);renderLEDs();draw()");
 assert.equal(app.evaluate("preservedEvents.length"),0);
 // Verify the actual preview evaluator against simple expected firmware outcomes.
 const evaluated=code=>json(app.evaluate(code));
 assert.deepEqual(evaluated('previewEffectAt({color:"#ff0000",brightness:20},[],500000,0,null)'),{color:"#ff0000",brightness:20,gradient:false});
 assert.equal(app.evaluate('previewEffectAt({color:"#ff0000",brightness:20},previewEffectIntervals([{kind:"visual-path-pulse",ledIndex:1,position:.5,width:.2,repeat:false,color:"#000000",brightness:80}],1,0).effects,500000,0,null).brightness'),80);
 assert.equal(app.evaluate('previewTimelineColor({color:"#ff0000",brightness:20},{stops:[{position:0,color:"#ff0000",brightness:40},{position:1,color:"#0000ff",brightness:40}],closureFade:20},1000000).color'),"#ff0000");
 assert.equal(app.evaluate('previewEffectAt({color:"#ff0000",brightness:20},previewEffectIntervals([{kind:"visual-path-color",ledIndex:1,position:.1,width:.04,repeat:true,color:"#00ff00",brightness:60}],1,5).effects,300000,5,null).color'),"#00ff00");
 // Invalid imports leave the draft untouched; exact event count and byte limits apply per pattern.
 const beforeBad=json(app.evaluate("exportV2()"));
 await importFile("importFile",{...ep,events:[{...allEffects[0],kind:"unsupported"}]});
 assert.deepEqual(json(app.evaluate("exportV2()")),beforeBad);
 assert(app.el("status").textContent.includes("Unsupported effect kind"));
 assert.throws(()=>app.evaluate('validateImportedEvents(Array(257).fill({}),leds)'),/256/);
 assert.throws(()=>app.evaluate('validateImportedEvents([{kind:"visual-path-color",ledIndex:leds[0].index,position:.5,width:.1,color:"#ff0000",brightness:30,repeat:false,extra:"x".repeat(49152)}],leds)'),/48 KB/);
 await importFile("importFile",{...ep,events:[{...allEffects[4],stops:[{position:0,color:"#ff0000",brightness:20},{position:.0000001,color:"#00ff00",brightness:20},{position:1,color:"#0000ff",brightness:20}]}]});
 assert(app.el("status").textContent.includes("Invalid exposure timeline stop"));
 // Real path click, brush and timeline controls operate on the selected editor geometry.
 await importFile("importFile",{...ep,events:[]});
 app.select("effectLed","1");
 const point=evaluated("editorPath(leds[0])(.25)");
 app.el("preview").onclick({clientX:point[0],clientY:point[1]});
 assert.equal(app.evaluate("preservedEvents.length"),1);
 app.el("add").click();
 app.el("brushMode").checked=true;app.el("brushMode").onchange();
 app.evaluate("hiddenPreviewLEDs.add(leds.find(l=>l.index!==1))");
 app.el("brushBrightness").value=37;
 app.el("preview").onpointerdown({button:0,pointerId:1,clientX:point[0],clientY:point[1]});
 app.el("preview").onpointerup({pointerId:1,clientX:point[0],clientY:point[1]});
 assert(app.evaluate("preservedEvents.length>1&&preservedEvents.every(e=>e.ledIndex===1)"));
 app.el("undoEffect").click();assert.equal(app.evaluate("preservedEvents.length"),1);
 app.el("brushMode").checked=false;app.el("brushMode").onchange();
 app.select("timelineLed","1");app.el("timelineSegments").value=5;app.el("timelineEnabled").checked=true;app.el("timelineEnabled").onchange();
 assert(app.evaluate("selectedTimeline().stops.length===6"));
 app.el("clearEffects").click();assert.equal(app.evaluate("preservedEvents.length"),1);assert.equal(app.evaluate("preservedEvents[0].kind"),"exposure-color-timeline");
 app.el("pinPreview").click();assert.equal(app.el("pinnedPreview").hidden,false);
 app.el("unpinPreview").click();assert.equal(app.el("pinnedPreview").hidden,true);
 // Dual-arm workflow: create secondary directly from the editor, without a file.
 let dual=start();
 const dualImport=async(id,value)=>dual.el(id).onchange({target:{files:[{size:100,text:async()=>JSON.stringify(value)}],value:"file"}});
 dual.enter({s:5,r:3,exposure:30,name:"Primary S5 R3"});
 dual.el("r").oninput();const primaryDraft=json(dual.evaluate("exportV2()"));
 assert.equal(dual.el("primaryPatternRotation").value,"0");
 assert.equal(dual.el("secondaryPatternRotation").value,"0");
 assert.equal(dual.el("rotationOptions").hidden,true);
 assert.equal(dual.el("compositionDurationControls").hidden,true);
 dual.el("editArm2").click();assert.equal(dual.el("editorArmStatus").textContent,"Editing secondary LED arm");
 assert.equal(dual.el("profile").value,saved().assignments[1]);
 assert.equal(dual.el("exposureLabel").textContent,"Pattern Duration (seconds)");
 assert.equal(dual.el("exportComposition").disabled,true);
 dual.el("cancelArm2").click();assert.equal(dual.evaluate("arm2Pattern"),null);
 assert.deepEqual(json(dual.evaluate("exportV2()")),primaryDraft);
 dual.el("editArm2").click();dual.enter({s:3,r:1,exposure:15,name:"Secondary S3 R1"});
 dual.el("r").oninput();
 const baseSeconds=json(dual.evaluate("currentTimingPlan()"));
 assert.equal(baseSeconds.shared,3);assert.equal(baseSeconds.mainRPM,6);
 assert.deepEqual(baseSeconds.arms.map(w=>[w.start,w.end]),[[0,30],[0,10]]);
 assert.equal(dual.el("mainPeriod").textContent,"4.00 RPM");
 assert.equal(dual.el("ledPeriod").textContent,"12.00 RPM");
 assert.equal(dual.el("compositionDurationControls").hidden,false);
 assert.equal(dual.el("compositionDuration").value,"30");
 assert.equal(dual.el("compositionDurationReadout").textContent,"30.00 s");
 assert.equal(dual.el("compositionRPM").textContent,"6.00 RPM");
 assert(dual.el("compositionTiming").textContent.includes("Secondary: 10.00 s illuminated"));
 assert.equal(dual.evaluate("exportV2().exposureSeconds"),15);
 dual.step("compositionDuration",10);assert.equal(dual.el("compositionDuration").value,"40");
 assert.equal(dual.el("exposure").value,"15");
 dual.step("compositionDuration",-10);assert.equal(dual.el("compositionDuration").value,"30");
 assert.equal(dual.el("primaryPatternRotation").disabled,false);
 assert.equal(dual.el("secondaryPatternRotation").max,"360");
 assert(dual.el("rotationDurationSummary").textContent.includes("30.000 s (within Pattern Duration)"));
 // A rotation of the longest pattern extends the envelope without changing
 // the nominal RPM or either arm's illumination duration.
 dual.el("primaryPatternRotation").value=45;dual.el("primaryPatternRotation").oninput();
 const extended=json(dual.evaluate("currentTimingPlan()"));
 assert.equal(extended.shared,4);assert.equal(extended.mainRPM,6);
 assert.deepEqual(extended.arms.map(w=>[w.start,w.end]),[[1.25,31.25],[0,10]]);
 assert.equal(extended.illuminationEnd,31.25);
 assert(dual.el("rotationDurationSummary").textContent.includes("31.250 s (1.250 s beyond Pattern Duration)"));
 dual.el("resetPatternRotations").click();
 dual.step("secondaryPatternRotation",10);assert.equal(dual.el("secondaryPatternRotation").value,"10");
 dual.step("secondaryPatternRotation",-10);assert.equal(dual.el("secondaryPatternRotation").value,"0");
 const noDelay=json(dual.evaluate("editorPath(leds[0])(0)"));
 assert(Math.abs(noDelay[0]-300)<1e-9&&noDelay[1]>300,"secondary starts outward at opposite pivot");
 dual.el("secondaryPatternRotation").value=90;dual.el("secondaryPatternRotation").oninput();
 const delay=json(dual.evaluate("currentTimingPlan()"));assert.deepEqual(delay.arms.map(w=>[w.start,w.end]),[[0,30],[2.5,12.5]]);
 assert(Math.abs(delay.arms[1].rotation-Math.PI/2)<1e-10);
 // For every phase, delay is a rigid rotation of the entire LED path.
 dual.evaluate(`(()=>{
  const m={symmetry:3,revolutions:1,mode:"symmetry",offsetAngleDeg:30,direction:"cw"};
  const a=pathForArm(m,1,0,342,230,.4),b=pathForArm(m,1,Math.PI/2,342,230,.4);
  for(const t of [0,.03,.17,.23,.67,1]){
   const [x,y]=a(t),[u,v]=b(t);
   if(Math.abs(u-(300-(y-300)))>1e-8||Math.abs(v-(300+(x-300)))>1e-8)throw Error("Non-rigid rotation");
  }
 })()`);

 const delayed=json(dual.evaluate("editorPath(leds[0])(0)"));
 assert(Math.abs(delayed[0]-(300-(noDelay[1]-300)))<1e-9&&Math.abs(delayed[1]-300)<1e-9,"secondary rotated 90 degrees clockwise");
 // The actual combined canvas uses this same full-arm phase, not just the pivot phase.
 const strokes=dual.el("compositionPreview").context.strokes;
 assert(strokes.length>=2);
 assert(Math.abs(strokes[0].start[0]-300)<1e-8&&strokes[0].start[1]<300);
 assert(strokes.at(-1).start[0]<300&&Math.abs(strokes.at(-1).start[1]-300)<1e-8);
 // Pin the combined image while returning to the active-arm canvas for path edits.
 dual.el("showCompositionPreview").click();
 assert.equal(dual.el("preview").hidden,true);assert.equal(dual.el("combinedPreviewPanel").hidden,false);
 dual.el("pinPreview").click();dual.el("showPatternPreview").click();
 assert.equal(dual.el("preview").hidden,false);
 assert.equal(dual.el("pinnedCanvas").context.lastImage,dual.el("compositionPreview"));
 dual.el("unpinPreview").click();
 // Apply stores independent patterns and starts; invalid timing cannot be exported.
 dual.el("applyArm2").click();assert.equal(dual.el("editorArmStatus").textContent,"Editing primary LED arm");
 assert.deepEqual(json(dual.evaluate("exportV2()")),primaryDraft);
 assert.equal(dual.evaluate("arm2Pattern.motion.revolutions"),1);
 dual.el("exportComposition").click();
 const timedComp=JSON.parse(downloads.at(-1).href);
 assert.equal(timedComp.mainArmRevolutions,3);assert.equal(timedComp.exposureSeconds,30);
 assert.deepEqual(timedComp.arms.map(a=>a.pattern.exposureSeconds),[30,15]);
 assert.deepEqual(timedComp.arms.map(a=>a.illuminationStartSeconds),[0,2.5]);
 assert.deepEqual(timedComp.arms.map(a=>a.patternRotationDegrees),[0,90]);
 assert.equal(timedComp.illuminationEndSeconds,30);
 assert(timedComp.arms.every(a=>a.pattern.illuminationStartSeconds===undefined));
 assert.deepEqual(timedComp.arms[0].pattern.events,primaryDraft.events);
 const secondaryBefore=json(dual.evaluate("arm2Pattern"));
 dual.el("secondaryPatternRotation").value=360.01;dual.el("secondaryPatternRotation").oninput();
 assert.equal(dual.el("exportComposition").disabled,true);
 assert(dual.el("rotationIssue").textContent.includes("0 to 360"));
 assert.equal(dual.el("exportV2").disabled,false,"timing is composition metadata only");
 dual.el("secondaryPatternRotation").value=90;dual.el("secondaryPatternRotation").oninput();
 dual.el("editArm2").click();dual.el("exposure").value=45;dual.el("exposure").oninput();
 dual.el("compositionDuration").value=40;dual.el("compositionDuration").oninput();
 dual.el("secondaryPatternRotation").value=37.5;dual.el("secondaryPatternRotation").oninput();
 dual.el("cancelArm2").click();assert.equal(dual.el("exposure").value,"30");
 assert.equal(dual.el("compositionDuration").value,"30");
 assert.equal(dual.el("secondaryPatternRotation").value,"90");assert.deepEqual(json(dual.evaluate("arm2Pattern")),secondaryBefore);
 dual.el("editArm2").click();dual.el("exposure").value=45;dual.el("exposure").oninput();
 dual.el("compositionDuration").value=40;dual.el("compositionDuration").oninput();
 dual.el("applyArm2").click();assert.equal(dual.el("exposure").value,"30");
 dual.el("exportComposition").click();const sharedComp=JSON.parse(downloads.at(-1).href);
 assert.equal(sharedComp.exposureSeconds,40);assert.deepEqual(sharedComp.arms.map(a=>a.pattern.exposureSeconds),[30,45]);
 dual.el("exposure").value=20;dual.el("exposure").oninput();
 assert.equal(dual.evaluate("arm2Pattern.exposureSeconds"),45);assert.equal(dual.el("compositionDuration").value,"40");
 assert.equal(dual.el("mainPeriod").textContent,"9.00 RPM");
 assert.equal(dual.el("compositionRPM").textContent,"4.50 RPM");
 // Reload timed composition; old schema-v2 compositions lacking start fields default to zero.
 await dualImport("compositionFile",timedComp);
 assert.equal(dual.el("exposure").value,"30");assert.equal(dual.el("compositionDuration").value,"30");assert.equal(dual.el("secondaryPatternRotation").value,"90");
 dual.el("editArm2").click();assert.equal(dual.el("exposure").value,"15");dual.el("cancelArm2").click();
 assert.equal(dual.el("rotationOptions").open,true);
 dual.el("exportComposition").click();assert.deepEqual(JSON.parse(downloads.at(-1).href),timedComp);
 const legacyComp=json(timedComp);legacyComp.arms.forEach(a=>delete a.patternRotationDegrees);
 await dualImport("compositionFile",legacyComp);
 assert.deepEqual(json(dual.evaluate("readPatternRotations()")),[0,90]);
 const oldComp=json(legacyComp);oldComp.arms.forEach(a=>delete a.illuminationStartSeconds);
 await dualImport("compositionFile",oldComp);
 assert.deepEqual(json(dual.evaluate("readPatternRotations()")),[0,0]);
 const invalidComp=json(timedComp);invalidComp.arms[0].patternRotationDegrees=361;
 await dualImport("compositionFile",invalidComp);
 assert(dual.el("status").textContent.includes("Cannot open Composition"));
 assert.deepEqual(json(dual.evaluate("readPatternRotations()")),[0,0]);
 // The primary can be delayed instead if it has fewer revolutions. No LCM.
 const shorter=json(dual.evaluate("compositionTimingPlan([2,3],30,[180,0])"));
 assert.equal(shorter.shared,3);assert.equal(shorter.arms[0].duration,20);
 assert.deepEqual(shorter.arms.map(w=>[w.start,w.end]),[[5,25],[0,30]]);
 assert.throws(()=>dual.evaluate("compositionTimingPlan([2,3],30,[361,0])"),/0 to 360/);
 const equal=json(dual.evaluate("compositionTimingPlan([3,3],30,[0,37.5])"));
 assert.equal(equal.shared,4);assert.equal(equal.mainRPM,6);
 assert(Math.abs(equal.illuminationEnd-31.041666666666668)<1e-9);
 assert.equal(equal.arms[1].duration,30);
 assert.equal(dual.evaluate("compositionTimingPlan([3,3],30,[360,360]).shared"),3);
 // Export and import a composition whose illumination actually extends.
 await dualImport("compositionFile",timedComp);
 dual.el("primaryPatternRotation").value=45;dual.el("primaryPatternRotation").oninput();
 dual.el("exportComposition").click();
 const extendedComp=JSON.parse(downloads.at(-1).href);
 assert.equal(extendedComp.mainArmRevolutions,4);assert.equal(extendedComp.exposureSeconds,30);
 assert.equal(extendedComp.illuminationEndSeconds,31.25);
 await dualImport("compositionFile",extendedComp);
 assert.equal(dual.el("primaryPatternRotation").value,"45");
 assert(dual.el("rotationDurationSummary").textContent.includes("1.250 s beyond Pattern Duration"));
 // Loading a secondary file preserves its standalone duration and leaves composition duration alone.
 const other={...pattern("Replacement",12,1,35),exposureSeconds:15};
 await dualImport("arm2File",other);assert.equal(dual.el("exposure").value,"30");
 dual.el("editArm2").click();assert.equal(dual.el("exposure").value,"15");
 assert.equal(dual.el("compositionDuration").value,"30");
 await dualImport("importFile",{...other,exposureSeconds:12});
 assert.equal(dual.el("exposure").value,"12");assert.equal(dual.el("compositionDuration").value,"30");
 dual.el("applyArm2").click();assert.equal(dual.evaluate("arm2Pattern.exposureSeconds"),12);
 assert.equal(dual.el("exposure").value,"30");
 const legacyDuration=json(timedComp);legacyDuration.arms.forEach(a=>delete a.pattern.exposureSeconds);
 await dualImport("compositionFile",legacyDuration);
 assert.equal(dual.el("exposure").value,"30");assert.equal(dual.evaluate("arm2Pattern.exposureSeconds"),30);
 dual.el("clearArm2").click();
 assert.equal(dual.el("compositionDurationControls").hidden,true);
 assert.equal(dual.el("rotationOptions").hidden,true);
 assert.equal(dual.el("previewModes").hidden,true);
 assert.deepEqual(json(dual.evaluate("readPatternRotations()")),[0,0]);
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
