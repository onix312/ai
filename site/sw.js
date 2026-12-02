/* PrintFlow — служебный воркер: панель открывается мгновенно и не пропадает
   при мигании сети.

   Правила намеренно простые и безопасные для системы учёта:
     • данные (/api/*) НИКОГДА не кэшируются — цифры всегда живые;
     • статика берётся из сети, а копия в кэше — только запасной аэродром,
       поэтому обновление системы не оставляет старый интерфейс;
     • при обрыве связи открывается последняя рабочая версия страницы,
       а интерфейс сам показывает «Коннектор недоступен».

   Воркер регистрируется только в защищённом контексте (localhost или HTTPS):
   по обычному http с телефона браузер его не разрешает — это ограничение
   браузеров, а не PrintFlow. Панель на телефоне работает и без него. */

const CACHE = 'printflow-shell-v131';
/* Оболочка панели: всё, без чего интерфейс не соберётся офлайн.
   Список сверяется с index.html проверкой scripts/check.py — если в разметку
   добавили скрипт или стиль, проверка напомнит внести его сюда.
   Раньше список вёлся вручную и разошёлся: bridge.js, ops10.js,
   workshop.js и gcode-viewer.js не кэшировались, и офлайн-панель падала
   на первом же незагруженном модуле. */
const SHELL = [
  '/',
  '/index.html',
  '/m.html',
  '/control.html',
  '/assistant.html',
  '/pult.webmanifest',
  '/cashier.html',
  '/cashier.webmanifest',
  '/sbp.html',
  '/bank.html',
  '/labels.html',
  '/price-tags.html',
  '/spool.html',
  '/assets/theme-init.js',
  '/assets/theme-toggle.js',
  '/assets/tokens.css',
  '/assets/fonts.css',
  '/assets/fonts/inter-latin.woff2',
  '/assets/fonts/inter-cyrillic.woff2',
  '/assets/fonts/inter-cyrillic-ext.woff2',
  '/assets/fonts/jbmono-latin.woff2',
  '/assets/fonts/jbmono-cyrillic.woff2',
  '/assets/theme.css',
  '/assets/app.css',
  '/assets/more.css',
  '/assets/controls.css',
  '/assets/refine.css',
  '/assets/v19-shell.css',
  '/assets/nozza-design-v2.css',
  '/assets/core.js',
  '/assets/v19-shell.js',
  '/assets/colors.js',
  '/assets/icons.js',
  '/assets/sound.js',
  '/assets/knob.js',
  '/assets/amspath.js',
  '/assets/layers.js',
  '/assets/incidents.js',
  '/assets/gpuslice.js',
  '/assets/app.js',
  '/assets/queue.js',
  '/assets/stl-viewer.js',
  '/assets/stl-worker.js',
  '/assets/gcode-viewer.js',
  '/assets/ops.js',
  '/assets/ops10.js',
  '/assets/money.js',
  '/assets/finance.js',
  '/assets/products.js',
  '/assets/printer.js',
  '/assets/ams-autopilot.js',
  '/assets/shelf.js',
  '/assets/shelf-workspace.css',
  '/assets/qr.js',
  '/assets/bridge.js',
  '/assets/workshop.js',
  '/assets/print.js',
  '/assets/clientbot.js',
  '/assets/conveyor.js',
  '/assets/dist/printflow-app.js',
  '/assets/brand/nozza-logo.svg',
  '/assets/brand/nozza-mark.svg',
  '/assets/brand/favicon.svg',
  '/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Пока новая оболочка неполная, старый воркер продолжает обслуживать панель.
    await Promise.all(SHELL.map((url) => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('printflow-shell-') && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Живые данные, потоки и камера мимо кэша — иначе получим вчерашние цифры.
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE);
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      const cache = await caches.open(CACHE);
      // SHELL хранит /assets/app.css, а HTML просит /assets/app.css?v=… .
      const cached = await cache.match(url.pathname) || await cache.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const shell = await cache.match('/index.html');
        if (shell) return shell;
      }
      throw error;
    }
  })());
});
