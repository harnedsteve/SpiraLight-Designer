// Retire the isolated profile-test PWA after consolidation into the main Designer.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => {
 event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith("spiralight-arm-profiles-test-")).map(key => caches.delete(key)));
  await self.clients.claim();
  await self.registration.unregister();
 })());
});
