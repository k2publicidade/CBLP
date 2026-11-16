// Service worker do App CBLP.
// - Guarda o "casco" do app (HTML, JS, CSS, ícones) para abrir sem conexão.
// - NUNCA guarda respostas da API: dados pessoais não ficam no cache do navegador.
// - Nova versão: o nome do cache muda a cada publicação e o cache antigo é apagado.
const VERSION = '__BUILD_VERSION__';
const CACHE = `cblp-shell-${VERSION}`;
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './offline.html'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('cblp-shell-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // Arquivos com hash no nome: cache primeiro. Páginas: rede primeiro, cache se estiver sem conexão.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })));
    return;
  }
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && (e.request.mode === 'navigate' || SHELL.some((s) => url.pathname.endsWith(s.replace('./', '/'))))) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request.mode === 'navigate' ? './index.html' : e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then((hit) => hit || (e.request.mode === 'navigate' ? caches.match('./index.html').then((h) => h || caches.match('./offline.html')) : undefined))));
});

// Notificações: o aviso no telefone nunca traz conteúdo restrito; tocar abre o app no item certo após o login.
self.addEventListener('push', (e) => {
  let data = { title: 'App CBLP', body: 'Você tem uma atualização no app.', url: '/' };
  try { data = { ...data, ...(e.data ? e.data.json() : {}) }; } catch { /* sem dados */ }
  e.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: './icon-192.png', badge: './icon-192.png', data: { url: data.url } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => { for (const c of list) { if ('focus' in c) { c.navigate(e.notification.data.url); return c.focus(); } } return self.clients.openWindow(e.notification.data.url); }));
});
