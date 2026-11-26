// Tilawat PWA service worker — offline caching, RSC normalization, and PDF support.
const CACHE = "tilawat-v16";

const PRECACHE_URLS = [
  "/",
  "/surahs",
  "/read",
  "/tajweed",
  "/tarjama",
  "/manifest.json",
  "/vendor/pdf/pdf.min.js",
  "/vendor/pdf/pdf.worker.min.js",
];

function getNormalizedRscKey(url) {
  const cleanUrl = new URL(url.href);
  cleanUrl.searchParams.delete("_rsc");
  cleanUrl.searchParams.set("__rsc", "1");
  return cleanUrl.toString();
}

function buildOfflineHtml(pathname) {
  let backHref = "/";
  let backLabel = "Home Dashboard";
  if (pathname.startsWith("/read")) {
    backHref = "/read";
    backLabel = "16-Line Surahs";
  } else if (pathname.startsWith("/recite")) {
    backHref = "/surahs";
    backLabel = "Recite Surahs";
  } else if (pathname.startsWith("/tajweed")) {
    backHref = "/tajweed";
    backLabel = "Tajweed Surahs";
  } else if (pathname.startsWith("/tarjama")) {
    backHref = "/tarjama";
    backLabel = "Tarjama Surahs";
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Offline — Tilawat.ai</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8f6f0; color: #132a1e; margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .card { max-width: 420px; width: 100%; background: #fff; border: 1px solid #d6cbaf; border-radius: 20px; padding: 28px 24px; text-align: center; box-shadow: 0 8px 30px rgba(19,42,30,0.08); }
    h1 { font-size: 20px; margin: 0 0 10px; color: #112a1d; }
    p { font-size: 14px; line-height: 1.6; color: #527060; margin: 0 0 20px; }
    .actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
    a { display: inline-block; padding: 10px 18px; border-radius: 12px; font-size: 14px; font-weight: 600; text-decoration: none; }
    .primary { background: #14532d; color: #fff; }
    .secondary { background: #f3efe4; color: #193d2b; border: 1px solid #d6cbaf; }
  </style>
</head>
<body>
  <div class="card">
    <h1>You are Offline</h1>
    <p>Yeh Surah abhi offline save nahi hai. Internet connect karke isay ek baar open ya download karein, phir yeh offline bhi khulegi.</p>
    <div class="actions">
      <a class="primary" href="${backHref}">Back to ${backLabel}</a>
      <a class="secondary" href="/">Dashboard</a>
    </div>
  </div>
</body>
</html>`;
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.allSettled(PRECACHE_URLS.map((u) => c.add(u).catch(() => {})))
    )
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // Sirf GET requests aur same origin handle karo
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;

  // Development / Webpack HMR endpoints ko intercept na karo
  if (
    url.pathname.includes("_next/webpack-hmr") ||
    url.pathname.includes("__nextjs") ||
    url.pathname.includes("hot-update")
  ) {
    return;
  }

  // 1. PDFs (including /api/pdf/...): network first, cache on success, serve from cache when offline
  if (
    url.pathname.startsWith("/api/pdf/") ||
    url.pathname.endsWith(".pdf") ||
    url.pathname.includes(".pdf")
  ) {
    e.respondWith(
      (async () => {
        try {
          const response = await fetch(e.request);
          if (response && response.status === 200 && !url.searchParams.has("download")) {
            const copy = response.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
          }
          return response;
        } catch {
          const cached =
            (await caches.match(e.request)) ||
            (await caches.match(url.pathname));
          if (cached) return cached;
          return new Response("PDF Offline", { status: 503, statusText: "Offline" });
        }
      })()
    );
    return;
  }

  // 2. Next.js App Router RSC requests: normalize _rsc token so offline <Link> / router.push works
  const isRsc =
    e.request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isRsc) {
    const rscKey = getNormalizedRscKey(url);
    e.respondWith(
      (async () => {
        try {
          const response = await fetch(e.request);
          if (response && response.status === 200 && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE).then((c) => c.put(rscKey, copy)).catch(() => {});
          }
          return response;
        } catch {
          const cached =
            (await caches.match(rscKey)) ||
            (await caches.match(e.request));
          if (cached) return cached;

          // Client-rendered index/query pages (/tajweed?surah=X, /tarjama?surah=X) share the same RSC shell
          if (url.pathname === "/tajweed" || url.pathname === "/tarjama") {
            const baseRsc = await caches.match(`${url.origin}${url.pathname}?__rsc=1`);
            if (baseRsc) return baseRsc;
          }

          return new Response("Offline - RSC not cached", {
            status: 503,
            statusText: "Service Unavailable",
          });
        }
      })()
    );
    return;
  }

  // 3. Navigation (HTML document) & static assets
  e.respondWith(
    (async () => {
      const cached = await caches.match(e.request);

      try {
        const response = await fetch(e.request);
        if (response && response.status === 200 && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        }
        return response;
      } catch {
        if (cached) return cached;

        if (e.request.mode === "navigate") {
          // Try matching by pathname (e.g., /tajweed?surah=36 -> /tajweed, /read/36?page=2 -> /read/36)
          const pathMatch = await caches.match(url.pathname);
          if (pathMatch) return pathMatch;

          // Do NOT redirect back to "/" — show a helpful offline page with back link
          return new Response(buildOfflineHtml(url.pathname), {
            status: 200,
            headers: new Headers({ "Content-Type": "text/html; charset=utf-8" }),
          });
        }

        return new Response("Offline - Content not available", {
          status: 503,
          statusText: "Service Unavailable",
          headers: new Headers({ "Content-Type": "text/plain; charset=utf-8" }),
        });
      }
    })()
  );
});
