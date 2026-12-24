/* ==========================================================================
   MaaşAkışı - Çevrimdışı Kur Ayarı Penceresi (USD / EUR)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

  function formatTimeHHMM(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    return (
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
    );
  }

  function buildStatusBadgeText(meta) {
    if (!meta || !meta.lastUpdatedAt) {
      return meta && meta.source === 'manual' ? tt('rates.manual') : tt('rates.default');
    }
    const hhmm = formatTimeHHMM(meta.lastUpdatedAt);
    if (meta.source === 'live') {
      return hhmm ? tt('ratesExtra.liveAt', { time: hhmm }) : tt('rates.live');
    }
    return hhmm ? tt('ratesExtra.manualAt', { time: hhmm }) : tt('rates.manual');
  }

  function openCurrencyRateModal() {
    const state = App.Store.getState();
    const goldVal = Number(state.rates && state.rates.GOLD) || App.Defaults.DEFAULT_RATES.GOLD;
    const rubVal = Number(state.rates && state.rates.RUB) || App.Defaults.DEFAULT_RATES.RUB || 0.36;
    const meta = state.ratesMeta || { autoUpdate: true, lastUpdatedAt: null, source: 'live' };
    const badgeText = buildStatusBadgeText(meta);
    const isLive = meta.source === 'live' && Boolean(meta.lastUpdatedAt);

    const html = `
      <form id="rate-form" class="form-grid">
        <div class="rate-live-bar">
          <div class="rate-live-top">
            <button type="button" id="rate-fetch-btn" class="btn btn-secondary btn-sm">
              ${App.Icons.renderIcon('rotate-ccw', 14)} ${App.Utils.escapeHtml(tt('rates.refreshBtn'))}
            </button>
            <span id="rate-status-badge" class="health-pill ${isLive ? 'good' : 'empty'}">${App.Utils.escapeHtml(badgeText)}</span>
          </div>
          <label class="rate-auto-row">
            <span>${App.Utils.escapeHtml(tt('rates.autoUpdate'))}</span>
            <span class="switch">
              <input type="checkbox" id="rate-auto-toggle" ${meta.autoUpdate ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </span>
          </label>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="rate-usd">1 USD ($) → ₺</label>
            <input id="rate-usd" class="input" type="number" step="0.01" min="0.01" required value="${state.rates.USD}" />
          </div>
          <div class="field">
            <label for="rate-eur">1 EUR (€) → ₺</label>
            <input id="rate-eur" class="input" type="number" step="0.01" min="0.01" required value="${state.rates.EUR}" />
          </div>
          <div class="field">
            <label for="rate-rub">1 RUB (₽) → ₺</label>
            <input id="rate-rub" class="input" type="number" step="0.0001" min="0.0001" required value="${rubVal}" />
          </div>
          <div class="field">
            <label for="rate-gold">1 ${App.Utils.escapeHtml(tt('common.goldUnit'))} → ₺</label>
            <input id="rate-gold" class="input" type="number" step="0.01" min="0.01" required value="${goldVal}" />
          </div>
        </div>

        <p class="hint-text" style="margin:0; font-size:0.75rem; line-height:1.4;">
          ${App.Utils.escapeHtml(tt('rates.hint'))}
        </p>

        <div class="modal-actions" style="justify-content: space-between;">
          <button type="button" id="rate-reset-btn" class="btn btn-secondary btn-sm">${App.Utils.escapeHtml(tt('rates.resetBtn'))}</button>
          <div style="display:flex; gap:8px;">
            <button type="button" id="rate-cancel-btn" class="btn btn-secondary">${App.Utils.escapeHtml(tt('common.cancel'))}</button>
            <button type="submit" class="btn btn-primary">${App.Utils.escapeHtml(tt('common.save'))}</button>
          </div>
        </div>
      </form>
    `;

    App.UI.openModal(tt('rates.modalTitle'), html, (root, close) => {
      const form = root.querySelector('#rate-form');
      const usdInput = root.querySelector('#rate-usd');
      const eurInput = root.querySelector('#rate-eur');
      const rubInput = root.querySelector('#rate-rub');
      const goldInput = root.querySelector('#rate-gold');
      const fetchBtn = root.querySelector('#rate-fetch-btn');
      const statusBadge = root.querySelector('#rate-status-badge');
      const autoToggle = root.querySelector('#rate-auto-toggle');
      const resetBtn = root.querySelector('#rate-reset-btn');
      const cancelBtn = root.querySelector('#rate-cancel-btn');

      function updateBadge(nextMeta) {
        if (!statusBadge) return;
        statusBadge.textContent = buildStatusBadgeText(nextMeta);
        const liveNow = nextMeta.source === 'live' && Boolean(nextMeta.lastUpdatedAt);
        statusBadge.className = 'health-pill ' + (liveNow ? 'good' : 'empty');
      }

      cancelBtn.addEventListener('click', close);

      autoToggle.addEventListener('change', () => {
        App.Store.setRatesAutoUpdate(autoToggle.checked);
      });

      fetchBtn.addEventListener('click', async () => {
        if (!App.RatesService) return;
        fetchBtn.disabled = true;
        fetchBtn.textContent = tt('rates.refreshing');
        try {
          const curGold = parseFloat(goldInput.value) || goldVal;
          const curRub = parseFloat(rubInput.value) || rubVal;
          const res = await App.RatesService.fetchLiveRates(curGold, curRub);
          if (res.ok && res.rates) {
            usdInput.value = res.rates.USD;
            eurInput.value = res.rates.EUR;
            rubInput.value = res.rates.RUB;
            goldInput.value = res.rates.GOLD;
            App.Store.setRates(res.rates.USD, res.rates.EUR, res.rates.GOLD, {
              rub: res.rates.RUB,
              source: 'live',
              lastUpdatedAt: res.fetchedAt,
              skipDirty: true,
            });
            updateBadge({ source: 'live', lastUpdatedAt: res.fetchedAt });
            App.UI.showToast(tt('rates.updatedToast'));
          } else {
            App.UI.showToast(tt('rates.offlineToast'));
          }
        } finally {
          if (fetchBtn.isConnected) {
            fetchBtn.disabled = false;
            fetchBtn.innerHTML = `${App.Icons.renderIcon('rotate-ccw', 14)} ${App.Utils.escapeHtml(tt('rates.refreshBtn'))}`;
          }
        }
      });

      resetBtn.addEventListener('click', () => {
        usdInput.value = App.Defaults.DEFAULT_RATES.USD;
        eurInput.value = App.Defaults.DEFAULT_RATES.EUR;
        rubInput.value = App.Defaults.DEFAULT_RATES.RUB || 0.36;
        goldInput.value = App.Defaults.DEFAULT_RATES.GOLD;
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const usd = parseFloat(usdInput.value);
        const eur = parseFloat(eurInput.value);
        const rub = parseFloat(rubInput.value);
        const gold = parseFloat(goldInput.value);
        if (!(usd > 0) || !(eur > 0) || !(rub > 0) || !(gold > 0)) return;
        App.Store.setRates(usd, eur, gold, { rub, source: 'manual' });
        App.UI.showToast(tt('rates.savedToast'));
        close();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.CurrencyModal = { openCurrencyRateModal };
})(window);
