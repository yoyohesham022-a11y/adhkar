const CACHE_NAME = "adhkar-pwa-v11"
const APP_SHELL = [
    "index.html",
    "manifest.webmanifest",
    "HTML/index.html",
    "HTML/user.html",
    "HTML/create.html",
    "HTML/account.html",
    "HTML/maintenance.html",
    "CSS/style.css",
    "CSS/user.css",
    "CSS/create.css",
    "CSS/account.css",
    "CSS/maintenance.css",
    "JS/script.js",
    "JS/home.js",
    "JS/user.js",
    "JS/create.js",
    "JS/account.js",
    "JS/backup.js",
    "JS/supabase-config.js",
    "JS/cloud.js",
    "JS/pwa.js",
    "assets/icon-180.png",
    "assets/icon-192.png",
    "assets/icon-512.png"
]

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_SHELL.map(path => new URL(path, self.registration.scope))))
            .then(() => self.skipWaiting())
    )
})

self.addEventListener("notificationclick", event => {
    event.notification.close()
    const requestedUrl = event.notification.data?.url || "HTML/user.html"
    const scopeUrl = new URL(self.registration.scope)
    const requestedTarget = new URL(requestedUrl, scopeUrl)
    const targetUrl = requestedTarget.origin === scopeUrl.origin &&
        requestedTarget.pathname.startsWith(scopeUrl.pathname)
        ? requestedTarget
        : new URL("HTML/user.html", scopeUrl)
    event.waitUntil(
        self.clients.matchAll({ type: "window", includeUncontrolled: true })
            .then(clients => {
                const appClient = clients.find(client => {
                    const clientUrl = new URL(client.url)
                    return clientUrl.origin === targetUrl.origin &&
                        clientUrl.pathname.startsWith(new URL(self.registration.scope).pathname)
                })
                if (!appClient) return self.clients.openWindow(targetUrl.href)
                const navigation = typeof appClient.navigate === "function"
                    ? appClient.navigate(targetUrl.href)
                    : Promise.resolve(appClient)
                return navigation.then(client => client.focus())
            })
    )
})

self.addEventListener("push", event => {
    let payload = {}
    try {
        payload = event.data?.json() || {}
    } catch (error) {
        console.error("إشعار Push وصل بمحتوى غير صالح.", error)
    }

    const title = typeof payload.title === "string" ? payload.title : "تذكير من أذكار"
    const options = {
        body: typeof payload.body === "string" ? payload.body : "خد لحظة هدوء واذكر الله.",
        icon: new URL("assets/icon-192.png", self.registration.scope).href,
        badge: new URL("assets/icon-180.png", self.registration.scope).href,
        tag: typeof payload.tag === "string" ? payload.tag : "adhkar-reminder",
        data: { url: typeof payload.url === "string" ? payload.url : "HTML/user.html" }
    }
    event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys
                .filter(key => key.startsWith("adhkar-pwa-") && key !== CACHE_NAME)
                .map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    )
})

self.addEventListener("fetch", event => {
    const request = event.request
    const requestUrl = new URL(request.url)
    const scopePath = new URL(self.registration.scope).pathname
    if (request.method !== "GET" || requestUrl.origin !== self.location.origin ||
        !requestUrl.pathname.startsWith(scopePath)) return

    event.respondWith(
        fetch(request).then(response => {
            if (response.ok) {
                event.waitUntil(
                    caches.open(CACHE_NAME)
                        .then(cache => cache.put(request, response.clone()))
                        .catch(error => console.error("مش قادرين نحدّث نسخة الصفحة المحفوظة.", error))
                )
            }
            return response
        }).catch(async () => {
            const cache = await caches.open(CACHE_NAME)
            const cachedResponse = await cache.match(request, { ignoreSearch: true })
            if (cachedResponse) return cachedResponse
            if (request.mode === "navigate") {
                return cache.match(new URL("HTML/index.html", self.registration.scope))
            }
            return Response.error()
        })
    )
})
