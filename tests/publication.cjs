// Publication regression: no retired Designer build or isolated PWA remains.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");

(async () => {
 const index = read("index.html");
 const displayVersion = index.match(/id="version">Designer v([\d.]+)</)[1];
 const constantVersion = index.match(/const DESIGNER_VERSION="([\d.]+)"/)[1];
 assert.equal(displayVersion, constantVersion);
 assert(!/pixelblaze/i.test(index));
 assert(index.includes('id="darkModeToggle"'));
 for (const old of ["preview", "hardware-test", "effects-hardware-test", "arm-profiles-test"]) {
  const html = read(old + "/index.html");
  assert(!/pixelblaze|id="version"|<canvas/i.test(html), old + " serves no old Designer");
  assert(html.includes('content="0; url=../"'), old + " meta redirect");
  assert(html.includes('href="../"'), old + " fallback link");
  const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  let target;
  vm.runInNewContext(code, {location:{replace:url=>target=url}});
  assert.equal(new URL(target, "https://example.test/SpiraLight-Designer/" + old + "/index.html").pathname, "/SpiraLight-Designer/");
 }
 assert(!fs.existsSync(path.join(root, "arm-profiles-test/manifest.webmanifest")));
 assert(!fs.existsSync(path.join(root, "arm-profiles-test/icon.svg")));
 const events = {};
 const currentCache = read("sw.js").match(/const CACHE="([^"]+)"/)[1];
 assert(currentCache.startsWith("spiralight-designer-"));
 const caches = new Set(["spiralight-arm-profiles-test-v8", "spiralight-arm-profiles-test-old", currentCache, "unrelated"]);
 let skipped = false, claimed = false, unregistered = false;
 vm.runInNewContext(read("arm-profiles-test/sw.js"), {
  self: {
   addEventListener: (name, fn) => events[name] = fn,
   skipWaiting: async () => { skipped = true; },
   clients:{ claim: async () => {claimed = true;} },
   registration:{ unregister: async () => {unregistered = true;} }
  },
  caches: {keys: async()=>[...caches], delete:async key=>caches.delete(key)}
 });
 async function fire(name) {
  let result; events[name]({waitUntil:p=>result=p}); await result;
 }
 await fire("install"); assert(skipped);
 await fire("activate"); assert(claimed); assert(unregistered);
 assert.deepEqual([...caches], [currentCache, "unrelated"]);
 console.log("Publication, redirects and retired cache regression passed");
})().catch(error => {console.error(error); process.exitCode=1;});
