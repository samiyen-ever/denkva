/* ==========================================================================
   Denkva v2 - Çevrimdışı PWA Service Worker (Sıfır Sunucu, Cache-First Kabuk)
   ========================================================================== */
const CACHE_NAME = 'denkva-shell-v2-2026-12-p';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './locales/tr.json',
  './locales/en.json',
  './locales/ru.json',
  './data/subscription-catalog.json',
  './assets/icons/icon.svg',
  './assets/icons/favicon.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './src/theme/theme.css',
  './src/theme/styles.css',
  './src/theme/themes.css',
  './src/data/defaults.js',
  './src/i18n/localesBundle.js',
  './src/i18n/i18n.js',
  './src/components/icons.js',
  './src/utils/formatters.js',
  './src/utils/ratesService.js',
  './src/utils/cashflow.js',
  './src/utils/calendarExport.js',
  './src/utils/excelExport.js',
  './src/utils/cryptoBackup.js',
  './src/utils/backup.js',
  './src/utils/printReport.js',
  './src/state/migrations.js',
  './src/state/store.js',
  './src/state/selectorHub.js',
  './src/components/ui.js',
  './src/theme/atmosphereEngine.js',
  './src/theme/themeFx.js',
  './src/features/settings/currencyModal.js',
  './src/features/settings/themeGalleryModule.js',
  './src/features/optional/projectionModule.js',
  './src/features/optional/abCompareModule.js',
  './src/features/optional/leakRadarModule.js',
  './src/features/optional/simulatorModule.js',
  './src/features/optional/installmentsModule.js',
  './src/features/optional/quickPasteModule.js',
  './src/features/optional/quickEntryBar.js',
  './src/features/optional/statementImportModule.js',
  './src/features/optional/miniCalendarModule.js',
  './src/features/optional/lifeTimelineModule.js',
  './src/features/optional/profilesModule.js',
  './src/features/optional/shareCardModule.js',
  './src/features/optional/bufferModule.js',
  './src/features/optional/goalsModule.js',
  './src/features/optional/debtsModule.js',
  './src/features/optional/assetsAndCardsModule.js',
  './src/features/optional/priorityModule.js',
  './src/features/optional/periodCloseModule.js',
  './src/features/optional/wrappedStoryModule.js',
  './src/features/optional/commandPaletteModule.js',
  './src/features/optional/guidedTourModule.js',
  './src/features/optional/pinLockModule.js',
  './src/features/optional/onboardingWizardModule.js',
  './src/features/optional/demoModeModule.js',
  './src/features/ai/aiAssistantModule.js',
  './src/features/ai/receiptScannerModule.js',
  './src/features/ai/aiDrawerModule.js',
  './src/features/settings/toolsAndBackupView.js',
  './src/features/visualizations/sankeyChart.js',
  './src/features/visualizations/donutChart.js',
  './src/features/visualizations/jarsView.js',
  './src/features/visualizations/visualizationsView.js',
  './src/features/income/incomeView.js',
  './src/features/budget-models/budgetModelsView.js',
  './src/features/subscriptions/subscriptionsView.js',
  './src/features/categories/categoriesView.js',
  './src/features/expenses/expensesView.js',
  './src/app/app.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                (key.startsWith('maas-akisi-shell-') || key.startsWith('denkva-shell-')) &&
                key !== CACHE_NAME
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Harici API çağrıları (canlı kurlar, BYOK AI) doğrudan ağa gider, önbelleğe alınmaz
  if (url.origin !== self.location.origin) return;

  // Video (.mp4) ve Range header'lı akış isteklerini Service Worker'dan tamamen bypass et
  if (req.headers.has('range') || url.pathname.toLowerCase().endsWith('.mp4')) {
    return;
  }

  // Abonelik kataloğu: Network-First (GitHub'da güncellenince tüm cihazlarda anında tazelenir)
  if (url.pathname.endsWith('/data/subscription-catalog.json')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Sayfa açılışı: ağ öncelikli, çevrimdışında önbellekten index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Yerel statik dosyalar (lazy-load exceljs dahil): önbellek öncelikli + arka planda tazeleme
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
