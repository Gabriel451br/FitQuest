// Service worker: rede primeiro (versão sempre atual) com cache para uso offline.
const VERSION = 'fitquest-v4.12.0';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/style.css', './icons/icon.svg',
  './vendor/preact.js', './vendor/preact-hooks.js', './vendor/htm.js', './vendor/supabase.js', './js/config.js', './js/cloud.js', './js/views/auth.js',
  './js/app.js', './js/lib.js', './js/nav.js', './js/store.js', './js/selectors.js', './js/calc.js',
  './js/util.js', './js/foods.js', './js/game.js', './js/training.js',
  './js/photos.js', './js/cardio.js', './js/views/cardio.js', './js/ui.js', './js/swipe.js', './js/charts.js', './js/actions.js', './js/sound.js', './js/views/scanner.js', './js/barcode.js', './js/gps.js', './js/gpslive.js', './js/plans.js', './js/livecoach.js', './js/lockscreen.js', './js/data/units.js', './js/programs.js', './js/periodization.js', './js/data/programs.js', './js/views/programs.js', './js/levels.js', './js/views/emblem.js', './js/views/store.js', './js/views/workout.js', './js/views/lockprompt.js', './js/views/routines.js', './js/views/progress.js', './js/energy.js', './js/mealsolver.js', './js/dietgen.js', './js/foodlog.js', './js/data/foodtraits.js', './js/views/mydiet.js', './js/data/mealideas.js', './js/views/energy.js', './js/calisthenics.js', './js/data/calisthenics.js', './js/views/cali.js', './js/data/gendb.js', './js/data/methods.js', './js/generator.js', './js/setplan.js',
  './js/macro.js', './js/views/bodymap.js', './js/views/builder.js', './js/views/overview.js',
  './js/views/macro.js', './js/social.js', './js/views/social.js',
  './js/data/taco.js', './js/data/exercises.js',
  './js/views/onboarding.js', './js/views/today.js', './js/views/training.js', './js/views/diet.js',
  './js/views/body.js', './js/physique.js', './js/insights.js', './js/views/musclemap.js', './js/views/assessment.js', './js/views/evolution.js', './js/views/goals.js', './js/views/journey.js', './js/views/settings.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // Rede primeiro (sempre a versão mais nova quando há internet); sem rede, usa o cache.
    // Timeout curto para não travar em conexão ruim.
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const key = e.request.mode === 'navigate' ? './index.html' : e.request;
        try {
          const r = await Promise.race([
            fetch(e.request, { cache: 'no-cache' }),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
          ]);
          if (r.ok) c.put(key, r.clone());
          return r;
        } catch {
          const hit = await c.match(key);
          if (hit) return hit;
          throw new Error('offline sem cache');
        }
      }),
    );
    return;
  }
  if (url.host.includes('fonts.googleapis.com') || url.host.includes('fonts.gstatic.com')) {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const hit = await c.match(e.request);
        const net = fetch(e.request).then((r) => { c.put(e.request, r.clone()); return r; }).catch(() => hit);
        return hit || net;
      }),
    );
  }
});

// Toque no painel do treino (notificação da tela de bloqueio): abre/foca o app no treino.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) {
        try { await c.navigate?.(url); } catch { /* mesma página */ }
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  })());
});
