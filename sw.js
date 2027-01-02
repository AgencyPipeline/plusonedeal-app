// Shows notifications when PlusOneDeal is closed, and opens the right screen when one is tapped. It keeps no data.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
const at = (name) => new URL(name, self.registration.scope).href;
const safe = (to) => (/^#\/[\w\-/?=&.%]*$/.test(to ?? '') ? to : '#/alerts');

self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* still has to show something */ }
  e.waitUntil(self.registration.showNotification(d.title || 'PlusOneDeal', { body: d.body || '', icon: at('icon-192.png'), badge: at('badge.png'), tag: d.tag || 'alerts', renotify: true, data: { to: safe(d.to) } }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const to = safe(e.notification.data?.to);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (open) => {
    const mine = open.find((c) => c.url.startsWith(self.registration.scope));
    if (!mine) return self.clients.openWindow(at(to));
    const shown = await mine.focus().catch(() => null); if (!shown) return self.clients.openWindow(at(to));
    shown.postMessage({ go: to }); return shown;
  }));
});
