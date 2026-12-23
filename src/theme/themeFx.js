/* ==========================================================================
   MaaşAkışı v2 - Atmosfer Köprüsü & Hafif Aksiyon Işıltısı (Geriye Uyumlu)
   Arka plan sahneleri artık GPU dostu src/theme/atmosphereEngine.js tarafından çizilir.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function syncThemeFx(themeId, fxIntensity, extraOpts) {
    const resolvedId =
      App.Defaults && App.Defaults.resolveThemeId ? App.Defaults.resolveThemeId(themeId) : themeId || 'light';
    const meta = (App.Defaults && App.Defaults.THEMES ? App.Defaults.THEMES : []).find(
      (t) => t.id === resolvedId
    );
    const level = ['vivid', 'calm', 'static'].includes(fxIntensity) ? fxIntensity : 'calm';
    const mode = meta ? meta.mode : document.documentElement.getAttribute('data-theme') || 'light';

    // Eski DOM katmanında kalıntı bırakma
    const legacyLayer = document.getElementById('theme-fx-layer');
    if (legacyLayer && legacyLayer.innerHTML !== '') {
      legacyLayer.innerHTML = '';
    }

    if (App.AtmosphereEngine && typeof App.AtmosphereEngine.sync === 'function') {
      const opts = extraOpts && typeof extraOpts === 'object' ? extraOpts : {};
      App.AtmosphereEngine.sync({
        themeId: resolvedId,
        mode,
        fxIntensity: level,
        glassDepth: opts.glassDepth || 'balanced',
        budgetPulseLight: Boolean(opts.budgetPulseLight),
        healthLevel: opts.healthLevel || 'off',
      });
    } else {
      const root = document.documentElement;
      root.setAttribute('data-theme', mode);
      root.setAttribute('data-theme-id', resolvedId);
      root.setAttribute('data-fx-intensity', level);
      root.setAttribute('data-reduce-motion', level === 'static' ? 'true' : 'false');
    }
  }

  // Ödendi / Alındı / Tampon aksiyonlarında abartısız mikro ışıltı (Sade Kağıt'ta sessiz)
  function triggerSparkle() {
    const state = App.Store ? App.Store.getState() : {};
    const themeId =
      App.Defaults && App.Defaults.resolveThemeId
        ? App.Defaults.resolveThemeId(state.themeId)
        : state.themeId || 'light';
    const level = state.fxIntensity || (state.reduceMotion ? 'static' : 'calm');
    const prefersReduced =
      typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (themeId === 'light' || level === 'static' || prefersReduced) return;

    const el = document.createElement('div');
    el.className = 'fx-sparkle-burst intensity-' + level;
    const glyph = themeId === 'xmas_winter' ? '❄' : '✦';
    const count = level === 'vivid' ? 5 : 3;
    let stars = '';
    for (let i = 0; i < count; i++) {
      stars += `<span class="fx-sparkle-star">${glyph}</span>`;
    }
    el.innerHTML = stars;
    document.body.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 680);
  }

  App.ThemeFx = {
    syncThemeFx,
    triggerSparkle,
  };
})(window);
