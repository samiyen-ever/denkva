/* ==========================================================================
   MaaşAkışı - Ücretsiz, API Anahtarsız & Çift Yedekli Kur Motoru
   1) jsDelivr Currency API  2) Cloudflare Pages Yedek  3) open.er-api (USD/EUR)
   Hiçbir kullanıcı verisi gönderilmez; yalnızca kamuya açık kurlar okunur.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

  const TROY_OUNCE_GRAMS = 31.1034768;
  const FETCH_TIMEOUT_MS = 6000;
  const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

  const SOURCES = [
    {
      id: 'jsdelivr',
      kind: 'fawaz',
      url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/try.json',
    },
    {
      id: 'pages_dev',
      kind: 'fawaz',
      url: 'https://latest.currency-api.pages.dev/v1/currencies/try.json',
    },
    {
      id: 'open_er_api',
      kind: 'erapi',
      url: 'https://open.er-api.com/v6/latest/TRY',
    },
  ];

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function safeInverse(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return null;
    const inv = 1 / num;
    return Number.isFinite(inv) && inv > 0 ? inv : null;
  }

  async function fetchJsonWithTimeout(url, timeoutMs) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-cache',
        signal: controller ? controller.signal : undefined,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function round4(n) {
    return Math.round(n * 10000) / 10000;
  }

  async function fetchLiveRates(fallbackGoldTry, fallbackRubTry) {
    const keepGold =
      Number(fallbackGoldTry) > 0
        ? round2(Number(fallbackGoldTry))
        : App.Defaults.DEFAULT_RATES.GOLD;
    const keepRub =
      Number(fallbackRubTry) > 0
        ? round4(Number(fallbackRubTry))
        : App.Defaults.DEFAULT_RATES.RUB || 0.36;

    for (let i = 0; i < SOURCES.length; i++) {
      const src = SOURCES[i];
      try {
        const data = await fetchJsonWithTimeout(src.url, FETCH_TIMEOUT_MS);
        if (src.kind === 'fawaz' && data && data.try && typeof data.try === 'object') {
          const usdInv = safeInverse(data.try.usd);
          const eurInv = safeInverse(data.try.eur);
          const rubInv = safeInverse(data.try.rub);
          const xauInv = safeInverse(data.try.xau);
          if (usdInv && eurInv) {
            const goldGram = xauInv ? round2(xauInv / TROY_OUNCE_GRAMS) : keepGold;
            return {
              ok: true,
              provider: src.id,
              goldIncluded: Boolean(xauInv),
              rates: {
                USD: round2(usdInv),
                EUR: round2(eurInv),
                RUB: rubInv ? round4(rubInv) : keepRub,
                GOLD: goldGram > 0 ? goldGram : keepGold,
              },
              fetchedAt: new Date().toISOString(),
            };
          }
        } else if (src.kind === 'erapi' && data && data.rates && typeof data.rates === 'object') {
          const usdInv = safeInverse(data.rates.USD);
          const eurInv = safeInverse(data.rates.EUR);
          const rubInv = safeInverse(data.rates.RUB);
          if (usdInv && eurInv) {
            return {
              ok: true,
              provider: src.id,
              goldIncluded: false,
              rates: {
                USD: round2(usdInv),
                EUR: round2(eurInv),
                RUB: rubInv ? round4(rubInv) : keepRub,
                GOLD: keepGold,
              },
              fetchedAt: new Date().toISOString(),
            };
          }
        }
      } catch (err) {
        // Sıradaki yedek kaynağa sessizce geç
      }
    }

    return {
      ok: false,
      error: tt('storeMsg.ratesOfflineError'),
    };
  }

  let autoRefreshInFlight = false;

  async function maybeAutoRefreshRates() {
    if (autoRefreshInFlight) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const state = App.Store.getState();
    const meta = state.ratesMeta || { autoUpdate: true, lastUpdatedAt: null, source: 'live' };

    // Otomatik güncelleme kapalıysa veya kullanıcı kurları elle sabitlediyse üzerine yazma
    if (!meta.autoUpdate) return;
    if (meta.source === 'manual' && meta.lastUpdatedAt) return;

    if (meta.lastUpdatedAt) {
      const lastMs = Date.parse(meta.lastUpdatedAt);
      if (Number.isFinite(lastMs) && Date.now() - lastMs < SIX_HOURS_MS) {
        return;
      }
    }

    autoRefreshInFlight = true;
    try {
      const currentGold = Number(state.rates && state.rates.GOLD) || App.Defaults.DEFAULT_RATES.GOLD;
      const currentRub = Number(state.rates && state.rates.RUB) || App.Defaults.DEFAULT_RATES.RUB || 0.36;
      const result = await fetchLiveRates(currentGold, currentRub);
      if (result.ok && result.rates) {
        // Güncelleme sırasında kullanıcı manuel moda geçmediyse uygula
        const latestMeta = App.Store.getState().ratesMeta || {};
        if (latestMeta.source === 'manual' && latestMeta.lastUpdatedAt) return;
        App.Store.setRates(result.rates.USD, result.rates.EUR, result.rates.GOLD, {
          rub: result.rates.RUB,
          source: 'live',
          lastUpdatedAt: result.fetchedAt,
          skipDirty: true,
        });
      }
    } finally {
      autoRefreshInFlight = false;
    }
  }

  App.RatesService = {
    fetchLiveRates,
    maybeAutoRefreshRates,
  };
})(window);
