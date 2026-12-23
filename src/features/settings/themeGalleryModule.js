/* ==========================================================================
   MaaşAkışı v2 — Görünüm Stüdyosu (6 İmza Tema + 3 Kişisel Görünüm Ayarı)
   Atmosfer Hareketi · Cam Derinliği · Opsiyonel Bütçe Nabzı Işığı
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderThemeCard(t, selectedId) {
    const { escapeHtml } = App.Utils;
    const isSel = t.id === selectedId;
    const isDark = t.mode === 'dark';
    const lineColor = isDark ? 'rgba(248, 250, 252, 0.72)' : 'rgba(15, 23, 42, 0.56)';
    return `
      <button
        type="button"
        class="studio-theme-card ${isSel ? 'selected' : ''}"
        data-pick-theme="${escapeHtml(t.id)}"
        aria-pressed="${isSel ? 'true' : 'false'}"
      >
        <div class="studio-mini-stage" style="background:${escapeHtml(t.previewBg)};">
          <div class="studio-mini-glow" style="background:${escapeHtml(t.previewGlow || 'none')};"></div>
          <div class="studio-mini-top">
            <span class="studio-mode-pill ${isDark ? 'is-dark' : 'is-light'}">${isDark ? 'Koyu' : 'Açık'}</span>
            ${isSel ? '<span class="studio-check-badge" aria-hidden="true">✓</span>' : ''}
          </div>
          <div
            class="studio-mini-glass"
            style="background:${escapeHtml(t.previewCard)}; border-color:${escapeHtml(t.previewBorder || 'rgba(148,163,184,0.28)')};"
          >
            <div class="studio-mini-lines">
              <span class="studio-mini-line w-70" style="background:${lineColor};"></span>
              <span class="studio-mini-line w-45" style="background:${escapeHtml(t.previewAccent)};"></span>
            </div>
            <span
              class="studio-mini-dot"
              style="background:linear-gradient(135deg, ${escapeHtml(t.previewAccent)}, ${escapeHtml(t.previewAccent2 || t.previewAccent)});"
            ></span>
          </div>
        </div>
        <div class="studio-card-head">
          <span class="studio-card-name">${escapeHtml(t.name)}</span>
          ${t.tag ? `<span class="studio-card-tag">${escapeHtml(t.tag)}</span>` : ''}
        </div>
        <div class="studio-card-desc">${escapeHtml(t.desc)}</div>
      </button>
    `;
  }

  function renderThemeGallery(container) {
    const state = App.Store.getState();
    const { renderIcon } = App.Icons;
    const themes = App.Defaults.THEMES || [];
    const selectedId =
      App.Defaults.resolveThemeId ? App.Defaults.resolveThemeId(state.themeId) : state.themeId || 'light';
    const fxLevel = state.fxIntensity || (state.reduceMotion ? 'static' : 'calm');
    const glassDepth = ['matte', 'balanced', 'crystal'].includes(state.glassDepth)
      ? state.glassDepth
      : 'balanced';
    const pulseEnabled = Boolean(state.budgetPulseLight);
    const prefersReduced =
      typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Yeniden çizim sırasında kaydırma konumunu koru
    const prevScrollEl = container.closest('.modal-panel');
    const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;

    container.innerHTML = `
      <div class="studio-head">
        <p class="card-subtitle" style="margin:0;">6 imza tema ve canlı atmosfer — karta tıkladığın anda uygulanır.</p>
        <button type="button" id="theme-surprise-btn" class="btn btn-secondary btn-sm">
          ${renderIcon('shuffle', 15)} Bana Sürpriz Yap
        </button>
      </div>

      <div class="studio-theme-grid" role="group" aria-label="İmza temalar">
        ${themes.map((t) => renderThemeCard(t, selectedId)).join('')}
      </div>

      <div class="studio-settings-panel" aria-label="Kişisel görünüm ayarları">
        <div class="studio-setting-row">
          <div class="studio-setting-info">
            <div class="studio-setting-title">Atmosfer Hareketi</div>
            <div class="studio-setting-desc">Arka plan sahnesinin akıcılığı. Sekme arka plana geçince otomatik durur.</div>
            ${
              prefersReduced
                ? '<span class="studio-reduced-note">Sisteminde "Hareketi Azalt" açık olduğu için animasyon statik tutuluyor.</span>'
                : ''
            }
          </div>
          <div class="viz-switcher" role="tablist" aria-label="Atmosfer hareketi">
            <button type="button" class="viz-switch-btn ${fxLevel === 'static' ? 'active' : ''}" data-fx-level="static">Kapalı</button>
            <button type="button" class="viz-switch-btn ${fxLevel === 'calm' ? 'active' : ''}" data-fx-level="calm">Sakin</button>
            <button type="button" class="viz-switch-btn ${fxLevel === 'vivid' ? 'active' : ''}" data-fx-level="vivid">Canlı</button>
          </div>
        </div>

        <div class="studio-setting-row">
          <div class="studio-setting-info">
            <div class="studio-setting-title">Cam Derinliği</div>
            <div class="studio-setting-desc">Kart, üst çubuk ve modalların bulanıklık ve yüzey saydamlık kademesi.</div>
          </div>
          <div class="viz-switcher" role="tablist" aria-label="Cam derinliği">
            <button type="button" class="viz-switch-btn ${glassDepth === 'matte' ? 'active' : ''}" data-glass-depth="matte">Mat</button>
            <button type="button" class="viz-switch-btn ${glassDepth === 'balanced' ? 'active' : ''}" data-glass-depth="balanced">Dengeli</button>
            <button type="button" class="viz-switch-btn ${glassDepth === 'crystal' ? 'active' : ''}" data-glass-depth="crystal">Kristal</button>
          </div>
        </div>

        <div class="studio-setting-row">
          <div class="studio-setting-info">
            <div class="studio-setting-title">Bütçe Nabzı Işığı</div>
            <div class="studio-setting-desc">Tepe ve kenar ortam ışığına mevcut bütçe tempona göre çok ince renk tonu verir.</div>
            <div class="studio-pulse-legend">
              <span><i class="studio-pulse-dot good"></i>Ferah</span>
              <span><i class="studio-pulse-dot warning"></i>Hızlı tempo</span>
              <span><i class="studio-pulse-dot danger"></i>Erken bitme riski</span>
            </div>
          </div>
          <label class="switch" aria-label="Bütçe Nabzı Işığı aç veya kapat">
            <input type="checkbox" id="studio-pulse-toggle" ${pulseEnabled ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-pick-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.pickTheme;
        App.Store.setThemeId(id);
        const meta = themes.find((t) => t.id === id);
        if (meta) App.UI.showToast('Tema: ' + meta.name);
      });
    });

    const surpriseBtn = container.querySelector('#theme-surprise-btn');
    if (surpriseBtn) {
      surpriseBtn.addEventListener('click', () => {
        const others = themes.filter((t) => t.id !== selectedId);
        const pick = others[Math.floor(Math.random() * others.length)] || themes[0];
        App.Store.setThemeId(pick.id);
        App.UI.showToast('Sürpriz tema: ' + pick.name + ' ✨');
      });
    }

    container.querySelectorAll('[data-fx-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = btn.dataset.fxLevel;
        App.Store.setFxIntensity(lvl);
        const names = { static: 'Kapalı (Statik)', calm: 'Sakin', vivid: 'Canlı' };
        App.UI.showToast('Atmosfer hareketi: ' + (names[lvl] || lvl));
      });
    });

    container.querySelectorAll('[data-glass-depth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const depth = btn.dataset.glassDepth;
        App.Store.setGlassDepth(depth);
        const names = { matte: 'Mat', balanced: 'Dengeli', crystal: 'Kristal' };
        App.UI.showToast('Cam derinliği: ' + (names[depth] || depth));
      });
    });

    const pulseToggle = container.querySelector('#studio-pulse-toggle');
    if (pulseToggle) {
      pulseToggle.addEventListener('change', () => {
        App.Store.setBudgetPulseLight(pulseToggle.checked);
        App.UI.showToast(
          pulseToggle.checked
            ? 'Bütçe Nabzı Işığı açıldı.'
            : 'Bütçe Nabzı Işığı kapatıldı.'
        );
      });
    }

    if (prevScrollEl && prevScrollTop > 0) {
      prevScrollEl.scrollTop = prevScrollTop;
    }
  }

  function openThemeGalleryModal() {
    App.UI.openModal(
      'Görünüm Stüdyosu',
      '<div id="theme-gallery-modal-mount"></div>',
      (root) => {
        const mount = root.querySelector('#theme-gallery-modal-mount');
        function draw() {
          if (!document.body.contains(mount)) return;
          renderThemeGallery(mount);
        }
        draw();
        const unsub = App.Store.subscribe(() => {
          if (!document.body.contains(mount)) {
            unsub();
            return;
          }
          draw();
        });
      },
      { wide: true }
    );
  }

  App.Features = App.Features || {};
  App.Features.ThemeGallery = { renderThemeGallery, openThemeGalleryModal };
})(window);
