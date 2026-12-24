/* ==========================================================================
   MaaşAkışı - v2-B: Sızıntı Radarı (Küçük & Sık Harcamalar Analizi)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const tCat = (c) => (c ? (App.I18n ? App.I18n.translateCategoryName(c) : c.name) : '');
  const accSuf = (n) => (App.I18n ? App.I18n.trNumberSuffix(n, 'acc') : "'i");

  function renderLeakRadarModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, formatInputNumber, toTry, getPaydayCountdown } = App.Utils;
    const { renderIcon } = App.Icons;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const thresholdTry = Number(state.leakThresholdTry) || 250;

    // Eşik altındaki küçük harcamaları bul
    const smallExpenses = state.expenses.filter(
      (e) => (Number(e.amountTry) || 0) > 0 && (Number(e.amountTry) || 0) <= thresholdTry
    );

    // Sık tekrarlanan kalemleri (isim veya kategori bazlı) grupla
    const byTitle = {};
    const defExpTitle = tt('optLeak.defaultExpenseTitle');
    state.expenses.forEach((e) => {
      const amt = Number(e.amountTry) || 0;
      if (amt <= 0) return;
      const key = (e.title || defExpTitle).trim().toLowerCase();
      if (!byTitle[key]) {
        byTitle[key] = {
          title: (e.title || defExpTitle).trim(),
          categoryId: e.categoryId,
          count: 0,
          totalTry: 0,
          isSmall: amt <= thresholdTry,
        };
      }
      byTitle[key].count += 1;
      byTitle[key].totalTry += amt;
      if (amt <= thresholdTry) byTitle[key].isSmall = true;
    });

    const repeatedOrSmallGroups = Object.values(byTitle)
      .filter((g) => g.isSmall || g.count >= 2)
      .sort((a, b) => b.totalTry - a.totalTry)
      .slice(0, 5);

    const smallTotalTry = smallExpenses.reduce((s, e) => s + (Number(e.amountTry) || 0), 0);
    const totalNormalTry = App.Store.getNormalExpensesTry();
    const smallSharePct = totalNormalTry > 0 ? Math.round((smallTotalTry / totalNormalTry) * 100) : 0;

    const cycle = getPaydayCountdown(state.payday);
    const daysPassed = Math.max(1, cycle.daysPassed || 1);
    const totalDays = Math.max(1, cycle.totalCycleDays || 30);
    const projectedCycleLeakTry = (smallTotalTry / daysPassed) * totalDays;
    const projectedYearlyLeakTry = projectedCycleLeakTry * 12;

    const presetsTry = [100, 250, 500];

    const groupsHtml =
      repeatedOrSmallGroups.length === 0
        ? `<div class="empty-state">
            <strong>${escapeHtml(tt('optLeak.emptyTitle'))}</strong>
            <p>${escapeHtml(tt('optLeak.emptyDesc', { amount: formatMoney(thresholdTry, state) }))}</p>
          </div>`
        : `<div class="list-stack">
            ${repeatedOrSmallGroups
              .map((g) => {
                const cat = App.Store.getCategoryById(g.categoryId);
                return `
                  <div class="list-item">
                    <div class="list-item-left">
                      <span class="cat-badge-icon" style="background:${escapeHtml(cat.color)};">
                        ${renderIcon(cat.icon, 17)}
                      </span>
                      <div>
                        <div class="item-title">
                          ${escapeHtml(g.title)}
                          <span class="sub-badge">${escapeHtml(tt('optLeak.countBadge', { count: g.count }))}</span>
                        </div>
                        <div class="item-meta">
                          ${escapeHtml(tt('optLeak.metaAvg', { cat: tCat(cat), avg: formatMoney(g.totalTry / g.count, state) }))}
                        </div>
                      </div>
                    </div>
                    <div class="list-item-right">
                      <strong class="item-amount expense">${formatMoney(g.totalTry, state)}</strong>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">${renderIcon('droplet', 18)} ${escapeHtml(tt('optLeak.title'))}</h3>
          <p class="card-subtitle">${escapeHtml(tt('optLeak.sub'))}</p>
        </div>
      </div>

      <form id="leak-threshold-form" class="leak-threshold-bar">
        <div class="field" style="flex:1; min-width:170px;">
          <label for="leak-threshold-input">${escapeHtml(tt('optLeak.lblThreshold', { cur: currencyMeta.label }))}</label>
          <input
            id="leak-threshold-input"
            class="input"
            type="number"
            min="1"
            step="any"
            value="${formatInputNumber(thresholdTry, state)}"
          />
        </div>
        <button type="submit" class="btn btn-primary btn-sm" style="height:42px;">${escapeHtml(tt('optLeak.btnApply'))}</button>
      </form>

      <div class="filter-chips" style="margin-top:8px;">
        ${presetsTry
          .map(
            (val) => `
          <button type="button" class="chip ${Math.round(thresholdTry) === val ? 'active' : ''}" data-leak-preset="${val}">
            ${escapeHtml(tt('optLeak.presetUnder', { amount: formatMoney(val, state) }))}
          </button>
        `
          )
          .join('')}
      </div>

      <div class="proj-stats-row" style="margin-bottom:12px;">
        <div class="proj-stat">
          <span class="item-meta">${escapeHtml(tt('optLeak.statUnderLabel', { count: smallExpenses.length }))}</span>
          <strong style="color:var(--warning);">${formatMoney(smallTotalTry, state)}</strong>
          <span class="item-meta">${escapeHtml(tt('optLeak.statShare', { pct: smallSharePct, suf: accSuf(smallSharePct) }))}</span>
        </div>
        <div class="proj-stat">
          <span class="item-meta">${escapeHtml(tt('optLeak.statCycleLabel'))}</span>
          <strong style="color:var(--danger);">${formatMoney(projectedCycleLeakTry, state)}</strong>
          <span class="item-meta">${escapeHtml(tt('optLeak.statCycleSub'))}</span>
        </div>
        <div class="proj-stat">
          <span class="item-meta">${escapeHtml(tt('optLeak.statYearlyLabel'))}</span>
          <strong>${formatMoney(projectedYearlyLeakTry, state)}</strong>
          <span class="item-meta">${escapeHtml(tt('optLeak.statYearlySub'))}</span>
        </div>
      </div>

      ${groupsHtml}
    `;

    container.querySelector('#leak-threshold-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = parseFloat(container.querySelector('#leak-threshold-input').value);
      if (!(raw > 0)) return;
      const valTry = toTry(raw, state.currency, state.rates);
      App.Store.setLeakThresholdTry(valTry);
      App.UI.showToast(tt('optLeak.toastUpdated'));
    });

    container.querySelectorAll('[data-leak-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.setLeakThresholdTry(Number(btn.dataset.leakPreset));
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.LeakRadarModule = { renderLeakRadarModule };
})(window);
