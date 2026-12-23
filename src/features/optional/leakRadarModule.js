/* ==========================================================================
   MaaşAkışı - v2-B: Sızıntı Radarı (Küçük & Sık Harcamalar Analizi)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderLeakRadarModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, formatInputNumber, toTry, getPaydayCountdown } = App.Utils;
    const { renderIcon } = App.Icons;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency];
    const thresholdTry = Number(state.leakThresholdTry) || 250;

    // Eşik altındaki küçük harcamaları bul
    const smallExpenses = state.expenses.filter(
      (e) => (Number(e.amountTry) || 0) > 0 && (Number(e.amountTry) || 0) <= thresholdTry
    );

    // Sık tekrarlanan kalemleri (isim veya kategori bazlı) grupla
    const byTitle = {};
    state.expenses.forEach((e) => {
      const amt = Number(e.amountTry) || 0;
      if (amt <= 0) return;
      const key = (e.title || 'Harcama').trim().toLowerCase();
      if (!byTitle[key]) {
        byTitle[key] = {
          title: (e.title || 'Harcama').trim(),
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
            <strong>Şu an sızıntı tespit edilmedi</strong>
            <p>${formatMoney(thresholdTry, state)} altındaki küçük veya sık tekrarlanan harcamalarınız burada listelenir.</p>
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
                          <span class="sub-badge">${g.count} kez</span>
                        </div>
                        <div class="item-meta">
                          ${escapeHtml(cat.name)} · Ortalama ${formatMoney(g.totalTry / g.count, state)}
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
          <h3 class="card-title">${renderIcon('droplet', 18)} Sızıntı Radarı</h3>
          <p class="card-subtitle">Küçük ve sık tekrarlanan harcamaların dönem sonunda oluşturduğu toplam etkiyi yakalar.</p>
        </div>
      </div>

      <form id="leak-threshold-form" class="leak-threshold-bar">
        <div class="field" style="flex:1; min-width:170px;">
          <label for="leak-threshold-input">Küçük Harcama Eşiği (${currencyMeta.label})</label>
          <input
            id="leak-threshold-input"
            class="input"
            type="number"
            min="1"
            step="any"
            value="${formatInputNumber(thresholdTry, state)}"
          />
        </div>
        <button type="submit" class="btn btn-primary btn-sm" style="height:42px;">Eşiği Uygula</button>
      </form>

      <div class="filter-chips" style="margin-top:8px;">
        ${presetsTry
          .map(
            (val) => `
          <button type="button" class="chip ${Math.round(thresholdTry) === val ? 'active' : ''}" data-leak-preset="${val}">
            ${formatMoney(val, state)} altı
          </button>
        `
          )
          .join('')}
      </div>

      <div class="proj-stats-row" style="margin-bottom:12px;">
        <div class="proj-stat">
          <span class="item-meta">Eşik Altı Toplam (${smallExpenses.length} kayıt)</span>
          <strong style="color:var(--warning);">${formatMoney(smallTotalTry, state)}</strong>
          <span class="item-meta">Giderlerin %${smallSharePct}'i</span>
        </div>
        <div class="proj-stat">
          <span class="item-meta">Tahmini Dönem Sonu</span>
          <strong style="color:var(--danger);">${formatMoney(projectedCycleLeakTry, state)}</strong>
          <span class="item-meta">Mevcut hızla ay sonu</span>
        </div>
        <div class="proj-stat">
          <span class="item-meta">Yıllık Etkisi</span>
          <strong>${formatMoney(projectedYearlyLeakTry, state)}</strong>
          <span class="item-meta">12 dönemlik projeksiyon</span>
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
      App.UI.showToast('Sızıntı eşiği güncellendi.');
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
