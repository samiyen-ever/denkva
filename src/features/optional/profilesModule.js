/* ==========================================================================
   MaaşAkışı - v2-C: Hazır Hayat Profilleri Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const MODEL_NAMES = {
    '50_30_20': '50 / 30 / 20 Kuralı',
    pay_yourself_first: 'Önce Kendine Öde',
    zero_based: 'Sıfır Tabanlı Bütçe',
    daily_limit: 'Günlük Limit',
  };

  function renderProfilesSection(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;
    const profiles = App.Defaults.LIFE_PROFILES || [];

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">${renderIcon('user', 18)} Hazır Hayat Profilleri</h2>
          <p class="card-subtitle">Tek tıkla size uygun plan ve araçları uygulayın; dilerseniz mevcut verilerinizi koruyarak, dilerseniz örnek taslakla başlayın.</p>
        </div>
      </div>

      <div class="profiles-grid">
        ${profiles
          .map(
            (p) => `
          <div class="profile-card">
            <div class="profile-card-head">
              <span class="profile-dot" style="background:${escapeHtml(p.color)};"></span>
              <strong>${escapeHtml(p.name)}</strong>
            </div>
            <p class="profile-tagline">${escapeHtml(p.tagline)}</p>
            <div class="profile-meta-list">
              <span>Plan: <strong>${escapeHtml(MODEL_NAMES[p.budgetModel] || p.budgetModel)}</strong></span>
              <span>Taslak Gelir: <strong>${formatMoney(
                p.incomeMode === 'items' && Array.isArray(p.sampleIncomeItems)
                  ? p.sampleIncomeItems.reduce((s, i) => s + (Number(i.amountTry) || 0), 0)
                  : p.sampleIncomeTry,
                state
              )}</strong></span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" style="width:100%; margin-top:auto;" data-apply-profile="${p.id}">
              Profili İncele / Uygula
            </button>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    container.querySelectorAll('[data-apply-profile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const profile = profiles.find((p) => p.id === btn.dataset.applyProfile);
        if (profile) openApplyProfileModal(profile, state);
      });
    });
  }

  function openApplyProfileModal(profile, state) {
    const { escapeHtml, formatMoney } = App.Utils;
    const html = `
      <div class="form-grid">
        <p style="margin:0; font-size:0.9rem; color:var(--text-secondary);">
          <strong>${escapeHtml(profile.name)}</strong> profilini nasıl uygulamak istersiniz? Uyguladıktan sonra tüm alanları dilediğiniz gibi düzenleyebilirsiniz.
        </p>

        <div class="profile-choice-box">
          <strong>1. Mevcut Verilerimi Koru (Sadece Plan & Ayarlar)</strong>
          <p class="hint-text" style="margin:4px 0 10px;">
            Gelir ve harcamalarınıza dokunmaz; yalnızca <strong>${escapeHtml(MODEL_NAMES[profile.budgetModel])}</strong> planını ve önerilen araçları etkinleştirir.
          </p>
          <button type="button" id="prof-mode-keep" class="btn btn-primary btn-sm">Verilerimi Koruyarak Uygula</button>
        </div>

        <div class="profile-choice-box">
          <strong>2. Örnek Verilerle Taslak Başlat</strong>
          <p class="hint-text" style="margin:4px 0 10px;">
            ${formatMoney(profile.sampleIncomeTry, state)} örnek gelir, etiketli örnek harcamalar ve aboneliklerle hazır bir taslak oluşturur (mevcut harcama listesinin yerine geçer).
          </p>
          <button type="button" id="prof-mode-sample" class="btn btn-secondary btn-sm">Örnek Taslakla Başlat</button>
        </div>

        <div class="modal-actions">
          <button type="button" id="prof-cancel" class="btn btn-secondary">İptal</button>
        </div>
      </div>
    `;

    App.UI.openModal(profile.name + ' Profili', html, (root, close) => {
      root.querySelector('#prof-cancel').addEventListener('click', close);

      root.querySelector('#prof-mode-keep').addEventListener('click', () => {
        App.Store.applyLifeProfile(profile.id, 'settings_only');
        App.UI.showToast(profile.name + ' ayarları mevcut verileriniz korunarak uygulandı.');
        close();
      });

      root.querySelector('#prof-mode-sample').addEventListener('click', () => {
        App.Store.applyLifeProfile(profile.id, 'full_sample');
        App.UI.showToast(profile.name + ' örnek taslağı yüklendi.');
        close();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.ProfilesModule = { renderProfilesSection };
})(window);
