/* ==========================================================================
   MaaşAkışı - Çevrimdışı Kur Ayarı Penceresi (USD / EUR)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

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
      return meta && meta.source === 'manual' ? 'Manuel' : 'Varsayılan';
    }
    const hhmm = formatTimeHHMM(meta.lastUpdatedAt);
    if (meta.source === 'live') {
      return hhmm ? `Canlı · ${hhmm}` : 'Canlı';
    }
    return hhmm ? `Manuel · ${hhmm}` : 'Manuel';
  }

  function openCurrencyRateModal() {
    const state = App.Store.getState();
    const goldVal = Number(state.rates && state.rates.GOLD) || App.Defaults.DEFAULT_RATES.GOLD;
    const meta = state.ratesMeta || { autoUpdate: true, lastUpdatedAt: null, source: 'live' };
    const badgeText = buildStatusBadgeText(meta);
    const isLive = meta.source === 'live' && Boolean(meta.lastUpdatedAt);

    const html = `
      <form id="rate-form" class="form-grid">
        <div class="rate-live-bar">
          <div class="rate-live-top">
            <button type="button" id="rate-fetch-btn" class="btn btn-secondary btn-sm">
              🔄 Kurları Güncelle
            </button>
            <span id="rate-status-badge" class="health-pill ${isLive ? 'good' : 'empty'}">${App.Utils.escapeHtml(badgeText)}</span>
          </div>
          <label class="rate-auto-row">
            <span>Otomatik güncelle (6 saatte bir)</span>
            <span class="switch">
              <input type="checkbox" id="rate-auto-toggle" ${meta.autoUpdate ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </span>
          </label>
        </div>

        <div class="field">
          <label for="rate-usd">1 USD ($) kaç ₺?</label>
          <input id="rate-usd" class="input" type="number" step="0.01" min="0.01" required value="${state.rates.USD}" />
        </div>
        <div class="field">
          <label for="rate-eur">1 EUR (€) kaç ₺?</label>
          <input id="rate-eur" class="input" type="number" step="0.01" min="0.01" required value="${state.rates.EUR}" />
        </div>
        <div class="field">
          <label for="rate-gold">1 Gram Altın kaç ₺?</label>
          <input id="rate-gold" class="input" type="number" step="0.01" min="0.01" required value="${goldVal}" />
        </div>

        <p class="hint-text" style="margin:0; font-size:0.75rem; line-height:1.4;">
          Kurlar kamuya açık kaynaklardan çekilir, hiçbir verin gönderilmez. Gram Altın uluslararası spot ons bazlıdır; banka makasına göre elle düzeltebilirsin.
        </p>

        <div class="modal-actions" style="justify-content: space-between;">
          <button type="button" id="rate-reset-btn" class="btn btn-secondary btn-sm">Varsayılana Sıfırla</button>
          <div style="display:flex; gap:8px;">
            <button type="button" id="rate-cancel-btn" class="btn btn-secondary">İptal</button>
            <button type="submit" class="btn btn-primary">Kaydet</button>
          </div>
        </div>
      </form>
    `;

    App.UI.openModal('Kur Ayarları', html, (root, close) => {
      const form = root.querySelector('#rate-form');
      const usdInput = root.querySelector('#rate-usd');
      const eurInput = root.querySelector('#rate-eur');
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
        App.UI.showToast(
          autoToggle.checked ? 'Otomatik kur güncelleme açıldı.' : 'Otomatik kur güncelleme kapatıldı.'
        );
      });

      fetchBtn.addEventListener('click', async () => {
        if (!App.RatesService) {
          App.UI.showToast('Kur servisi yüklenemedi.');
          return;
        }
        fetchBtn.disabled = true;
        fetchBtn.textContent = 'Güncelleniyor...';
        try {
          const curGold = parseFloat(goldInput.value) || goldVal;
          const res = await App.RatesService.fetchLiveRates(curGold);
          if (res.ok && res.rates) {
            usdInput.value = res.rates.USD;
            eurInput.value = res.rates.EUR;
            goldInput.value = res.rates.GOLD;
            App.Store.setRates(res.rates.USD, res.rates.EUR, res.rates.GOLD, {
              source: 'live',
              lastUpdatedAt: res.fetchedAt,
              skipDirty: true,
            });
            updateBadge({ source: 'live', lastUpdatedAt: res.fetchedAt });
            App.UI.showToast(
              res.goldIncluded
                ? 'Canlı USD, EUR ve Gram Altın kurları güncellendi.'
                : 'Canlı USD ve EUR kurları güncellendi (Gram Altın korundu).'
            );
          } else {
            App.UI.showToast(res.error || 'Kur kaynaklarına ulaşılamadı; mevcut kurlar korundu.');
          }
        } finally {
          if (fetchBtn.isConnected) {
            fetchBtn.disabled = false;
            fetchBtn.textContent = '🔄 Kurları Güncelle';
          }
        }
      });

      resetBtn.addEventListener('click', () => {
        usdInput.value = App.Defaults.DEFAULT_RATES.USD;
        eurInput.value = App.Defaults.DEFAULT_RATES.EUR;
        goldInput.value = App.Defaults.DEFAULT_RATES.GOLD;
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const usd = parseFloat(usdInput.value);
        const eur = parseFloat(eurInput.value);
        const gold = parseFloat(goldInput.value);
        if (!(usd > 0) || !(eur > 0) || !(gold > 0)) {
          App.UI.showToast('Lütfen geçerli kur değerleri girin.');
          return;
        }
        App.Store.setRates(usd, eur, gold, { source: 'manual' });
        App.UI.showToast('Kur ayarları manuel olarak kaydedildi.');
        close();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.CurrencyModal = { openCurrencyRateModal };
})(window);
