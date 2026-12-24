// Keeps BanglaDesk and the Bijoy converter on the computer, so they open without internet.
// scripts/build-site.mjs fills in the version and the list. Only the site's own files are kept,
// never anything a shop types or opens. Every other page of the site goes to the network as usual.
const VERSION = "dev";
const FILES = [];

const PREFIX = "bangla-kit-desk-"; // other sites share this address, so touch only our own
const address = (file) => new URL(file.replace(/index\.html$/, ""), self.registration.scope).href;

self.addEventListener("install", (e) => {
  // All files or none, so an old page never runs with new code.
  e.waitUntil(
    caches
      .open(PREFIX + VERSION)
      .then((c) => c.addAll(FILES.map((f) => new Request(address(f), { cache: "reload" })))),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith(PREFIX) && n !== PREFIX + VERSION)
            .map((n) => caches.delete(n)),
        ),
      ),
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const wanted = (url.origin + url.pathname).replace(/\/index\.html$/, "/");
  if (!FILES.some((f) => address(f) === wanted)) return;
  e.respondWith(
    caches
      .open(PREFIX + VERSION)
      .then((c) => c.match(wanted))
      .then((kept) => kept ?? fetch(e.request)),
  );
});
