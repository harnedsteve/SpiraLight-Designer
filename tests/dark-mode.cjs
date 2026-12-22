// Execute the exact early theme script against lightweight browser stubs.
// Usage: node tests/dark-mode.cjs [path to source containing the page]
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const source=fs.readFileSync(process.argv[2]||require("node:path").join(__dirname,"../index.html"),"utf8");
const raw=source.match(/<script id="themeController">([\s\S]*?)<\/script>/);
assert(raw,"theme initialization script exists");
assert(source.indexOf('<script id="themeController">')<source.indexOf("<style>"),"apply before CSS and first paint");
assert(!source.includes("filter: invert("),"never invert the pattern");
assert(source.includes('id="darkModeToggle"'),"the explicit toggle is present");
const lightColor=source.match(/<meta name="theme-color" content="([^"]+)"/)[1];
function browser(saved,systemDark,blocked=false){
    let stored=saved,domReady=false,theme,meta=lightColor,load,systemChange,toggleChange;
    const toggle={checked:false,addEventListener(name,fn){assert.equal(name,"change");toggleChange=fn}};
    const media={matches:systemDark,addEventListener(name,fn){assert.equal(name,"change");systemChange=fn}};
    const context={
        document:{documentElement:{setAttribute(name,value){assert.equal(name,"data-theme");theme=value}},
            querySelector(selector){assert.equal(selector,'meta[name="theme-color"]');return {getAttribute:()=>lightColor,setAttribute(name,value){assert.equal(name,"content");meta=value}}},
            getElementById(id){assert.equal(id,"darkModeToggle");return domReady?toggle:null},
            addEventListener(name,fn){assert.equal(name,"DOMContentLoaded");load=fn}},
        matchMedia(query){assert.equal(query,"(prefers-color-scheme: dark)");return media},
        localStorage:{getItem(key){assert.equal(key,"spiralight-ui-theme-v1");if(blocked)throw Error("blocked");return stored},
            setItem(key,value){assert.equal(key,"spiralight-ui-theme-v1");if(blocked)throw Error("blocked");stored=value}}
    };
    vm.runInNewContext(raw[1],context);
    return {theme:()=>theme,meta:()=>meta,stored:()=>stored,toggle,
        ready(){domReady=true;load()},
        change(dark){toggle.checked=dark;toggleChange()},
        system(dark){media.matches=dark;systemChange()}};
}
let b=browser(null,false);
assert.equal(b.theme(),"light");assert.equal(b.meta(),lightColor);
b.ready();assert.equal(b.toggle.checked,false);
b.system(true);assert.equal(b.theme(),"dark");assert.equal(b.toggle.checked,true);assert.equal(b.meta(),"#101114");
b.change(false);assert.equal(b.theme(),"light");assert.equal(b.stored(),"light");
b.system(true);assert.equal(b.theme(),"light");
b.change(true);assert.equal(b.stored(),"dark");
b=browser(b.stored(),false);assert.equal(b.theme(),"dark");assert.equal(b.meta(),"#101114");
b.ready();assert(b.toggle.checked);
b=browser("light",true);assert.equal(b.theme(),"light");b.ready();assert(!b.toggle.checked);
b=browser("invalid",true);assert.equal(b.theme(),"dark");
b=browser(null,false,true);b.ready();b.change(true);assert.equal(b.theme(),"dark");b.change(false);assert.equal(b.theme(),"light");
console.log("Dark mode preference and initialization regressions passed");
