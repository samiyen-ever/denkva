/* ==========================================================================
   MaaşAkışı - v2-C: Hazır Hayat Profilleri Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

  const KNOWN_PROFILE_IDS = new Set(['prof_standart', 'prof_coklu', 'prof_duzensiz']);

  function getModelName(modelId) {
    const valid = ['50_30_20', 'pay_yourself_first', 'zero_based', 'daily_limit'];
    return valid.includes(modelId) ? tt('optProf.models.' + modelId) : modelId;
  }

  function getProfileName(p) {
    return KNOWN_PROFILE_IDS.has(p.id) ? tt('optProf.profiles.' + p.id + '.name') : p.name;
  }

  function getProfileTagline(p) {
    return KNOWN_PROFILE_IDS.has(p.id) ? tt('optProf.profiles.' + p.id + '.tagline') : p.tagline;
  }

  function renderProfilesSection(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;
    const profiles = App.Defaults.LIFE_PROFILES || [];

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">${renderIcon('user', 18)} ${escapeHtml(tt('optProf.title'))}</h2>
          <p class="card-subtitle">${escapeHtml(tt('optProf.sub'))}</p>
        </div>
      </div>

      <div class="profiles-grid">
        ${profiles
          .map((p) => {
            const pName = getProfileName(p);
            const pTagline = getProfileTagline(p);
            const sampleTotalTry =
              p.incomeMode === 'items' && Array.isArray(p.sampleIncomeItems)
                ? p.sampleIncomeItems.reduce((s, i) => s + (Number(i.amountTry) || 0), 0)
                : p.sampleIncomeTry;
            return `
          <div class="profile-card">
            <div class="profile-card-head">
              <span class="profile-dot" style="background:${escapeHtml(p.color)};"></span>
              <strong>${escapeHtml(pName)}</strong>
            </div>
            <p class="profile-tagline">${escapeHtml(pTagline)}</p>
            <div class="profile-meta-list">
              <span>${tt('optProf.metaPlanHtml', { model: escapeHtml(getModelName(p.budgetModel)) })}</span>
              <span>${tt('optProf.metaIncomeHtml', { amount: formatMoney(sampleTotalTry, state) })}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" style="width:100%; margin-top:auto;" data-apply-profile="${p.id}">
              ${escapeHtml(tt('optProf.btnInspect'))}
            </button>
          </div>
        `;
          })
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
    const pName = getProfileName(profile);
    const modelName = getModelName(profile.budgetModel);
    const sampleTotalTry =
      profile.incomeMode === 'items' && Array.isArray(profile.sampleIncomeItems)
        ? profile.sampleIncomeItems.reduce((s, i) => s + (Number(i.amountTry) || 0), 0)
        : profile.sampleIncomeTry;

    const html = `
      <div class="form-grid">
        <p style="margin:0; font-size:0.9rem; color:var(--text-secondary);">
          ${tt('optProf.modalIntroHtml', { name: escapeHtml(pName) })}
        </p>

        <div class="profile-choice-box">
          <strong>${escapeHtml(tt('optProf.choice1Title'))}</strong>
          <p class="hint-text" style="margin:4px 0 10px;">
            ${tt('optProf.choice1DescHtml', { model: escapeHtml(modelName) })}
          </p>
          <button type="button" id="prof-mode-keep" class="btn btn-primary btn-sm">${escapeHtml(tt('optProf.choice1Btn'))}</button>
        </div>

        <div class="profile-choice-box">
          <strong>${escapeHtml(tt('optProf.choice2Title'))}</strong>
          <p class="hint-text" style="margin:4px 0 10px;">
            ${escapeHtml(tt('optProf.choice2Desc', { amount: formatMoney(sampleTotalTry, state) }))}
          </p>
          <button type="button" id="prof-mode-sample" class="btn btn-secondary btn-sm">${escapeHtml(tt('optProf.choice2Btn'))}</button>
        </div>

        <div class="modal-actions">
          <button type="button" id="prof-cancel" class="btn btn-secondary">${escapeHtml(tt('optProf.btnCancel'))}</button>
        </div>
      </div>
    `;

    App.UI.openModal(tt('optProf.modalTitle', { name: pName }), html, (root, close) => {
      root.querySelector('#prof-cancel').addEventListener('click', close);

      root.querySelector('#prof-mode-keep').addEventListener('click', () => {
        App.Store.applyLifeProfile(profile.id, 'settings_only');
        App.UI.showToast(tt('optProf.toastKeepApplied', { name: pName }));
        close();
      });

      root.querySelector('#prof-mode-sample').addEventListener('click', () => {
        App.Store.applyLifeProfile(profile.id, 'full_sample');
        App.UI.showToast(tt('optProf.toastSampleApplied', { name: pName }));
        close();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.ProfilesModule = { renderProfilesSection };
})(window);
