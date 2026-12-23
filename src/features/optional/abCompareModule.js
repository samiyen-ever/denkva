/* ==========================================================================
   MaaşAkışı - v2-B: "A vs. B" Karşılaştırmalı Senaryo Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  let draft = {
    aTitle: 'Seçenek A',
    aAmount: '',
    aCat: '',
    aTiming: 'now', // 'now' | 'next_month' | 'inst_3' | 'inst_6'
    bTitle: 'Seçenek B',
    bAmount: '',
    bCat: '',
    bTiming: 'inst_3',
  };

  function getMonthlyImpactTry(totalTry, timing) {
    if (timing === 'next_month') return 0;
    if (timing === 'inst_3') return totalTry / 3;
    if (timing === 'inst_6') return totalTry / 6;
    return totalTry;
  }

  function timingLabel(timing) {
    if (timing === 'next_month') return 'Gelecek maaşa ertele';
    if (timing === 'inst_3') return '3 taksit (bu ay 1/3)';
    if (timing === 'inst_6') return '6 taksit (bu ay 1/6)';
    return 'Bu ay peşin';
  }

  function renderAbCompareModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, toTry } = App.Utils;
    const { renderIcon } = App.Icons;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency];

    if (!draft.aCat || !state.categories.some((c) => c.id === draft.aCat)) {
      draft.aCat = state.categories[0].id;
    }
    if (!draft.bCat || !state.categories.some((c) => c.id === draft.bCat)) {
      draft.bCat = state.categories[0].id;
    }

    function catOptionsHtml(selectedId) {
      return state.categories
        .map(
          (c) =>
            `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
        )
        .join('');
    }

    function timingOptionsHtml(selected) {
      const opts = [
        ['now', 'Bu ay peşin'],
        ['inst_3', '3 taksit (aylık 1/3)'],
        ['inst_6', '6 taksit (aylık 1/6)'],
        ['next_month', 'Gelecek maaşa ertele'],
      ];
      return opts
        .map(
          ([val, lbl]) =>
            `<option value="${val}" ${val === selected ? 'selected' : ''}>${lbl}</option>`
        )
        .join('');
    }

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">${renderIcon('scale', 18)} "A vs. B" Karşılaştırmalı Senaryo</h3>
          <p class="card-subtitle">İki farklı harcama veya ödeme planını yan yana kıyaslayıp bütçenize en uygun olanı görün.</p>
        </div>
      </div>

      <div class="ab-inputs-grid">
        <div class="ab-option-box">
          <div class="ab-option-badge a">Seçenek A</div>
          <div class="form-grid" style="margin-top:8px;">
            <div class="field">
              <label for="ab-a-title">Karar / Ürün</label>
              <input id="ab-a-title" class="input" type="text" value="${escapeHtml(draft.aTitle)}" placeholder="Örn: Peşin Kulaklık" />
            </div>
            <div class="field">
              <label for="ab-a-amount">Toplam Tutar (${currencyMeta.label})</label>
              <input id="ab-a-amount" class="input" type="number" min="0" step="any" value="${escapeHtml(draft.aAmount)}" placeholder="Örn: 4500" />
            </div>
            <div class="field">
              <label for="ab-a-timing">Zamanlama / Şart</label>
              <select id="ab-a-timing" class="select">${timingOptionsHtml(draft.aTiming)}</select>
            </div>
            <div class="field">
              <label for="ab-a-cat">Kategori</label>
              <select id="ab-a-cat" class="select">${catOptionsHtml(draft.aCat)}</select>
            </div>
          </div>
        </div>

        <div class="ab-option-box">
          <div class="ab-option-badge b">Seçenek B</div>
          <div class="form-grid" style="margin-top:8px;">
            <div class="field">
              <label for="ab-b-title">Karar / Ürün</label>
              <input id="ab-b-title" class="input" type="text" value="${escapeHtml(draft.bTitle)}" placeholder="Örn: Taksitli veya Alternatif" />
            </div>
            <div class="field">
              <label for="ab-b-amount">Toplam Tutar (${currencyMeta.label})</label>
              <input id="ab-b-amount" class="input" type="number" min="0" step="any" value="${escapeHtml(draft.bAmount)}" placeholder="Örn: 3000" />
            </div>
            <div class="field">
              <label for="ab-b-timing">Zamanlama / Şart</label>
              <select id="ab-b-timing" class="select">${timingOptionsHtml(draft.bTiming)}</select>
            </div>
            <div class="field">
              <label for="ab-b-cat">Kategori</label>
              <select id="ab-b-cat" class="select">${catOptionsHtml(draft.bCat)}</select>
            </div>
          </div>
        </div>
      </div>

      <div id="ab-compare-results" style="margin-top:14px;"></div>
    `;

    const aTitleEl = container.querySelector('#ab-a-title');
    const aAmtEl = container.querySelector('#ab-a-amount');
    const aTimEl = container.querySelector('#ab-a-timing');
    const aCatEl = container.querySelector('#ab-a-cat');

    const bTitleEl = container.querySelector('#ab-b-title');
    const bAmtEl = container.querySelector('#ab-b-amount');
    const bTimEl = container.querySelector('#ab-b-timing');
    const bCatEl = container.querySelector('#ab-b-cat');

    const resultsEl = container.querySelector('#ab-compare-results');

    function updateComparison() {
      draft.aTitle = aTitleEl.value;
      draft.aAmount = aAmtEl.value;
      draft.aTiming = aTimEl.value;
      draft.aCat = aCatEl.value;

      draft.bTitle = bTitleEl.value;
      draft.bAmount = bAmtEl.value;
      draft.bTiming = bTimEl.value;
      draft.bCat = bCatEl.value;

      const rawA = parseFloat(draft.aAmount);
      const rawB = parseFloat(draft.bAmount);

      if (!(rawA > 0) && !(rawB > 0)) {
        resultsEl.innerHTML = `<div class="hint-text">Kıyaslamayı görmek için Seçenek A ve Seçenek B tutarlarını girin.</div>`;
        return;
      }

      const totalATry = toTry(rawA > 0 ? rawA : 0, state.currency, state.rates);
      const totalBTry = toTry(rawB > 0 ? rawB : 0, state.currency, state.rates);
      const monthATry = getMonthlyImpactTry(totalATry, draft.aTiming);
      const monthBTry = getMonthlyImpactTry(totalBTry, draft.bTiming);

      const projA = App.Features.ProjectionModule.computeProjection(state, monthATry);
      const projB = App.Features.ProjectionModule.computeProjection(state, monthBTry);

      const daysDiv = Math.max(1, projA.daysLeft === 0 ? 30 : projA.daysLeft);
      const dailyA = Math.max(0, projA.remainingTry) / daysDiv;
      const dailyB = Math.max(0, projB.remainingTry) / daysDiv;

      let winner = 'tie';
      if (monthATry < monthBTry) winner = 'A';
      else if (monthBTry < monthATry) winner = 'B';

      function renderCol(label, title, monthTry, proj, dailyTry, timing, isWinner) {
        const projText = !proj.hasIncome
          ? 'Gelir girilmedi'
          : proj.willRunOutEarly
          ? `${proj.daysCanLast} gün dayanır (${proj.runOutDateLabel})`
          : `Maaş gününe yeter (${formatMoney(proj.projectedEndBalanceTry, state)})`;

        return `
          <div class="ab-result-card ${isWinner ? 'winner' : ''}">
            <div class="ab-result-head">
              <strong>${escapeHtml(title || label)}</strong>
              ${isWinner ? '<span class="health-pill good">Daha Dengeli</span>' : ''}
            </div>
            <div class="item-meta" style="margin-bottom:8px;">${escapeHtml(timingLabel(timing))}</div>
            <div class="ab-metric-line">
              <span>Bu Ayki Etki</span>
              <strong style="color:var(--danger);">${formatMoney(monthTry, state)}</strong>
            </div>
            <div class="ab-metric-line">
              <span>Kalan Bütçe</span>
              <strong style="color:${proj.remainingTry < 0 ? 'var(--danger)' : 'var(--text-primary)'};">${formatMoney(proj.remainingTry, state)}</strong>
            </div>
            <div class="ab-metric-line">
              <span>Yeni Günlük Limit</span>
              <strong>${formatMoney(dailyTry, state)}/gün</strong>
            </div>
            <div class="ab-metric-line">
              <span>Projeksiyon</span>
              <strong style="color:${proj.willRunOutEarly ? 'var(--danger)' : 'var(--success)'}; text-align:right;">${escapeHtml(projText)}</strong>
            </div>
          </div>
        `;
      }

      const diffMonth = Math.abs(monthATry - monthBTry);
      const diffDaily = Math.abs(dailyA - dailyB);
      const winnerName =
        winner === 'A' ? draft.aTitle || 'Seçenek A' : draft.bTitle || 'Seçenek B';
      const diffMsg =
        winner === 'tie'
          ? 'İki seçeneğin de bu ayki bütçenize ve günlük limitinize etkisi eşit görünüyor.'
          : `<strong>${escapeHtml(winnerName)}</strong>, bu ay bütçenizde <strong>+${formatMoney(diffMonth, state)}</strong> daha fazla alan ve günde <strong>+${formatMoney(diffDaily, state)}</strong> daha yüksek limit bırakır.`;

      resultsEl.innerHTML = `
        <div class="plan-callout" style="margin-bottom:10px;">${diffMsg}</div>
        <div class="ab-inputs-grid">
          ${renderCol('Seçenek A', draft.aTitle, monthATry, projA, dailyA, draft.aTiming, winner === 'A')}
          ${renderCol('Seçenek B', draft.bTitle, monthBTry, projB, dailyB, draft.bTiming, winner === 'B')}
        </div>
      `;
    }

    [aTitleEl, aAmtEl, aTimEl, aCatEl, bTitleEl, bAmtEl, bTimEl, bCatEl].forEach((el) => {
      el.addEventListener('input', updateComparison);
      el.addEventListener('change', updateComparison);
    });
    updateComparison();
  }

  App.Features = App.Features || {};
  App.Features.AbCompareModule = { renderAbCompareModule };
})(window);
