/* ==========================================================================
   MaaşAkışı - v2-B: "A vs. B" Karşılaştırmalı Senaryo Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const tCat = (c) => (c ? (App.I18n ? App.I18n.translateCategoryName(c) : c.name) : '');

  let draft = {
    aTitle: '',
    aTitleTouched: false,
    aAmount: '',
    aCat: '',
    aTiming: 'now', // 'now' | 'next_month' | 'inst_3' | 'inst_6'
    bTitle: '',
    bTitleTouched: false,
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
    if (timing === 'next_month') return tt('optAb.timNextMonth');
    if (timing === 'inst_3') return tt('optAb.timInst3Short');
    if (timing === 'inst_6') return tt('optAb.timInst6Short');
    return tt('optAb.timNow');
  }

  function renderAbCompareModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, toTry } = App.Utils;
    const { renderIcon } = App.Icons;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;

    if (!draft.aCat || !state.categories.some((c) => c.id === draft.aCat)) {
      draft.aCat = state.categories[0].id;
    }
    if (!draft.bCat || !state.categories.some((c) => c.id === draft.bCat)) {
      draft.bCat = state.categories[0].id;
    }

    const displayATitle = draft.aTitleTouched ? draft.aTitle : tt('optAb.optionA');
    const displayBTitle = draft.bTitleTouched ? draft.bTitle : tt('optAb.optionB');

    function catOptionsHtml(selectedId) {
      return state.categories
        .map(
          (c) =>
            `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>${escapeHtml(tCat(c))}</option>`
        )
        .join('');
    }

    function timingOptionsHtml(selected) {
      const opts = [
        ['now', tt('optAb.timNow')],
        ['inst_3', tt('optAb.timInst3')],
        ['inst_6', tt('optAb.timInst6')],
        ['next_month', tt('optAb.timNextMonth')],
      ];
      return opts
        .map(
          ([val, lbl]) =>
            `<option value="${val}" ${val === selected ? 'selected' : ''}>${escapeHtml(lbl)}</option>`
        )
        .join('');
    }

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">${renderIcon('scale', 18)} ${escapeHtml(tt('optAb.title'))}</h3>
          <p class="card-subtitle">${escapeHtml(tt('optAb.sub'))}</p>
        </div>
      </div>

      <div class="ab-inputs-grid">
        <div class="ab-option-box">
          <div class="ab-option-badge a">${escapeHtml(tt('optAb.optionA'))}</div>
          <div class="form-grid" style="margin-top:8px;">
            <div class="field">
              <label for="ab-a-title">${escapeHtml(tt('optAb.lblDecision'))}</label>
              <input id="ab-a-title" class="input" type="text" value="${escapeHtml(displayATitle)}" placeholder="${escapeHtml(tt('optAb.phA'))}" />
            </div>
            <div class="field">
              <label for="ab-a-amount">${escapeHtml(tt('optAb.lblTotal', { cur: currencyMeta.label }))}</label>
              <input id="ab-a-amount" class="input" type="number" min="0" step="any" value="${escapeHtml(draft.aAmount)}" placeholder="${escapeHtml(tt('optAb.phAmtA'))}" />
            </div>
            <div class="field">
              <label for="ab-a-timing">${escapeHtml(tt('optAb.lblTiming'))}</label>
              <select id="ab-a-timing" class="select">${timingOptionsHtml(draft.aTiming)}</select>
            </div>
            <div class="field">
              <label for="ab-a-cat">${escapeHtml(tt('optAb.lblCategory'))}</label>
              <select id="ab-a-cat" class="select">${catOptionsHtml(draft.aCat)}</select>
            </div>
          </div>
        </div>

        <div class="ab-option-box">
          <div class="ab-option-badge b">${escapeHtml(tt('optAb.optionB'))}</div>
          <div class="form-grid" style="margin-top:8px;">
            <div class="field">
              <label for="ab-b-title">${escapeHtml(tt('optAb.lblDecision'))}</label>
              <input id="ab-b-title" class="input" type="text" value="${escapeHtml(displayBTitle)}" placeholder="${escapeHtml(tt('optAb.phB'))}" />
            </div>
            <div class="field">
              <label for="ab-b-amount">${escapeHtml(tt('optAb.lblTotal', { cur: currencyMeta.label }))}</label>
              <input id="ab-b-amount" class="input" type="number" min="0" step="any" value="${escapeHtml(draft.bAmount)}" placeholder="${escapeHtml(tt('optAb.phAmtB'))}" />
            </div>
            <div class="field">
              <label for="ab-b-timing">${escapeHtml(tt('optAb.lblTiming'))}</label>
              <select id="ab-b-timing" class="select">${timingOptionsHtml(draft.bTiming)}</select>
            </div>
            <div class="field">
              <label for="ab-b-cat">${escapeHtml(tt('optAb.lblCategory'))}</label>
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

    aTitleEl.addEventListener('input', () => {
      draft.aTitleTouched = true;
    });
    bTitleEl.addEventListener('input', () => {
      draft.bTitleTouched = true;
    });

    function updateComparison() {
      if (draft.aTitleTouched) draft.aTitle = aTitleEl.value;
      draft.aAmount = aAmtEl.value;
      draft.aTiming = aTimEl.value;
      draft.aCat = aCatEl.value;

      if (draft.bTitleTouched) draft.bTitle = bTitleEl.value;
      draft.bAmount = bAmtEl.value;
      draft.bTiming = bTimEl.value;
      draft.bCat = bCatEl.value;

      const curATitle = draft.aTitleTouched ? draft.aTitle : tt('optAb.optionA');
      const curBTitle = draft.bTitleTouched ? draft.bTitle : tt('optAb.optionB');

      const rawA = parseFloat(draft.aAmount);
      const rawB = parseFloat(draft.bAmount);

      if (!(rawA > 0) && !(rawB > 0)) {
        resultsEl.innerHTML = `<div class="hint-text">${escapeHtml(tt('optAb.emptyHint'))}</div>`;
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
          ? tt('optAb.noIncome')
          : proj.willRunOutEarly
          ? tt('optAb.projEarly', { days: proj.daysCanLast, date: proj.runOutDateLabel })
          : tt('optAb.projGood', { amount: formatMoney(proj.projectedEndBalanceTry, state) });

        return `
          <div class="ab-result-card ${isWinner ? 'winner' : ''}">
            <div class="ab-result-head">
              <strong>${escapeHtml(title || label)}</strong>
              ${isWinner ? `<span class="health-pill good">${escapeHtml(tt('optAb.winnerBadge'))}</span>` : ''}
            </div>
            <div class="item-meta" style="margin-bottom:8px;">${escapeHtml(timingLabel(timing))}</div>
            <div class="ab-metric-line">
              <span>${escapeHtml(tt('optAb.metricMonthImpact'))}</span>
              <strong style="color:var(--danger);">${formatMoney(monthTry, state)}</strong>
            </div>
            <div class="ab-metric-line">
              <span>${escapeHtml(tt('optAb.metricRemaining'))}</span>
              <strong style="color:${proj.remainingTry < 0 ? 'var(--danger)' : 'var(--text-primary)'};">${formatMoney(proj.remainingTry, state)}</strong>
            </div>
            <div class="ab-metric-line">
              <span>${escapeHtml(tt('optAb.metricNewDaily'))}</span>
              <strong>${escapeHtml(tt('optAb.perDayVal', { amount: formatMoney(dailyTry, state) }))}</strong>
            </div>
            <div class="ab-metric-line">
              <span>${escapeHtml(tt('optAb.metricProj'))}</span>
              <strong style="color:${proj.willRunOutEarly ? 'var(--danger)' : 'var(--success)'}; text-align:right;">${escapeHtml(projText)}</strong>
            </div>
          </div>
        `;
      }

      const diffMonth = Math.abs(monthATry - monthBTry);
      const diffDaily = Math.abs(dailyA - dailyB);
      const winnerName =
        winner === 'A' ? curATitle || tt('optAb.optionA') : curBTitle || tt('optAb.optionB');
      const diffMsg =
        winner === 'tie'
          ? escapeHtml(tt('optAb.diffTie'))
          : tt('optAb.diffWinnerHtml', {
              winner: escapeHtml(winnerName),
              month: formatMoney(diffMonth, state),
              daily: formatMoney(diffDaily, state),
            });

      resultsEl.innerHTML = `
        <div class="plan-callout" style="margin-bottom:10px;">${diffMsg}</div>
        <div class="ab-inputs-grid">
          ${renderCol(tt('optAb.optionA'), curATitle, monthATry, projA, dailyA, draft.aTiming, winner === 'A')}
          ${renderCol(tt('optAb.optionB'), curBTitle, monthBTry, projB, dailyB, draft.bTiming, winner === 'B')}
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
