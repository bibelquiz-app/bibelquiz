// Empfängt Mitteilungen, auch wenn die App geschlossen ist. Speichert keine Seiten zwischen.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* dann eben allgemein */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(m.title || 'Bibelquiz', { body: m.body || 'Es gibt etwas Neues.', tag: m.tag, renotify: !!m.tag, lang: 'de', icon: 'icon-192.png', data: { link: m.link } }),
    Number.isInteger(m.count) ? Promise.resolve(m.count ? self.navigator.setAppBadge?.(m.count) : self.navigator.clearAppBadge?.()).catch(() => {}) : null,
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = /^#\//.test(e.notification.data?.link) ? e.notification.data.link : '#/';
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (!open) return self.clients.openWindow(self.registration.scope + link);
    open.postMessage({ link });
    return open.focus();
  })());
});
