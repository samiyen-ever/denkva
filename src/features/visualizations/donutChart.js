/* ==========================================================================
   MaaşAkışı - Pasta / Halka Grafik (Donut) Görselleştirme Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  let donutScope = 'income'; // 'income' (Kalan Bütçe dahil) | 'expenses' (Sadece giderler)

  function renderDonut(container, state, breakdown, health) {
    const { escapeHtml, formatMoney } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const catLabel = (c) => (App.I18n ? App.I18n.translateCategoryName(c) : c ? c.name : '');
    const trSuf = App.I18n && App.I18n.trNumberSuffix ? App.I18n.trNumberSuffix : () => "'inde";
    const { receivedIncomeTry, expectedIncomeTry, totalExpensesTry, remainingTry, categoryFlows } = breakdown;
    const h = health || App.Store.getBudgetHealth();

    if (receivedIncomeTry <= 0 && totalExpensesTry <= 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>${escapeHtml(tt('viz.waitingData'))}${expectedIncomeTry > 0 ? ' (' + escapeHtml(formatMoney(expectedIncomeTry, state)) + ')' : ''}</strong>
          <p>${escapeHtml(tt('viz.waitingDesc'))}</p>
        </div>
      `;
      return;
    }

    // Alınan gelir yoksa otomatik sadece giderler göster
    const effectiveScope = receivedIncomeTry > 0 ? donutScope : 'expenses';
    const slices = categoryFlows.map((c) => ({
      id: c.id,
      label: catLabel(c),
      amountTry: c.amountTry,
      color: c.color,
      alertLevel: c.alertLevel || 'normal',
    }));

    if (effectiveScope === 'income' && remainingTry > 0) {
      const remColor =
        h.level === 'danger' ? '#ef4444' : h.level === 'warning' ? '#f59e0b' : '#10b981';
      slices.push({
        id: 'remaining_slice',
        label: tt('viz.remainingNode'),
        amountTry: remainingTry,
        color: remColor,
        alertLevel: h.level === 'danger' ? 'danger' : h.level === 'warning' ? 'warning' : 'normal',
      });
    }

    const totalVal = slices.reduce((sum, s) => sum + s.amountTry, 0);
    if (totalVal <= 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>${escapeHtml(tt('viz.donutEmpty'))}</strong>
          <p>${escapeHtml(tt('viz.donutEmptySub'))}</p>
        </div>
      `;
      return;
    }

    // SVG halka hesaplamaları
    const size = 220;
    const strokeWidth = 30;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;

    let offset = 0;
    const segmentsSvg = slices
      .map((slice, idx) => {
        const fraction = slice.amountTry / totalVal;
        const dash = fraction * circumference;
        const gapLen = slices.length > 1 ? Math.min(2.5, dash * 0.25) : 0;
        const visibleDash = Math.max(0.5, dash - gapLen);
        const pct = Math.round(fraction * 100);
        const el = `
          <circle
            class="donut-segment"
            cx="${size / 2}"
            cy="${size / 2}"
            r="${radius}"
            fill="none"
            stroke="${escapeHtml(slice.color)}"
            stroke-width="${strokeWidth}"
            stroke-dasharray="${visibleDash} ${circumference - visibleDash}"
            stroke-dashoffset="${-offset}"
            data-idx="${idx}"
          />
        `;
        offset += dash;
        return el;
      })
      .join('');

    const defaultCenterTitle =
      effectiveScope === 'income'
        ? tt('viz.donutTotalDist')
        : tt('viz.donutTotalExp');
    const defaultCenterValue = formatMoney(totalVal, state);
    const defaultCenterSub =
      h.level !== 'empty'
        ? `<span class="health-pill ${h.level}" style="margin-top:4px;">${escapeHtml(h.badge)}</span>`
        : escapeHtml(tt('viz.donutItems', { count: slices.length }));

    const limitById =
      App.Hub && App.Hub.getCategoryLimitStatuses
        ? App.Hub.getCategoryLimitStatuses().byId
        : {};

    const legendHtml = slices
      .map((slice, idx) => {
        const pct = Math.round((slice.amountTry / totalVal) * 100);
        const alertTag =
          slice.alertLevel === 'danger'
            ? `<span class="mini-alert danger">${escapeHtml(tt('viz.critTag'))}</span>`
            : slice.alertLevel === 'warning'
            ? `<span class="mini-alert warn">${escapeHtml(tt('viz.warnTag'))}</span>`
            : '';
        const lim = limitById[slice.id] || null;
        const limitMiniHtml = lim
          ? `<div class="donut-limit-inline">
              <div class="cat-limit-bar-track sm">
                <span class="cat-limit-bar-fill status-${lim.status}" style="width:${lim.barPct}%;"></span>
              </div>
              <span class="cat-limit-inline-meta status-${lim.status}">
                ${escapeHtml(
                  lim.status === 'exceeded'
                    ? tt('overview.limitExceededLine', { over: formatMoney(lim.overTry, state) })
                    : lim.status === 'warning'
                    ? tt('overview.limitWarnLine', { pct: lim.pct, suf: trSuf(lim.pct, 'loc') + 'sin', days: lim.monthDaysLeft })
                    : `${lim.pct}% (${formatMoney(lim.limitTry, state)})`
                )}
              </span>
            </div>`
          : '';
        return `
          <button type="button" class="donut-legend-row alert-${slice.alertLevel || 'normal'}${lim ? ' has-cat-limit' : ''}" data-idx="${idx}">
            <div class="donut-legend-top">
              <span class="donut-legend-left">
                <span class="donut-dot" style="background:${escapeHtml(slice.color)};"></span>
                <span class="donut-legend-name">${escapeHtml(slice.label)}</span>
                ${alertTag}
              </span>
              <span class="donut-legend-right">
                <strong>${escapeHtml(formatMoney(slice.amountTry, state))}</strong>
                <span class="donut-pct">${escapeHtml(tt('appShell.pct', { pct }))}</span>
              </span>
            </div>
            ${limitMiniHtml}
          </button>
        `;
      })
      .join('');

    container.innerHTML = `
      ${
        expectedIncomeTry > 0
          ? `<div class="hero-expected-note" style="margin:0 0 10px;">
              <span><strong>${escapeHtml(tt('viz.expectedExcluded'))}</strong></span>
              <strong>+${formatMoney(expectedIncomeTry, state)}</strong>
            </div>`
          : ''
      }
      ${
        receivedIncomeTry > 0
          ? `<div class="donut-scope-bar">
              <button type="button" class="chip ${effectiveScope === 'income' ? 'active' : ''}" data-scope="income">
                ${escapeHtml(tt('viz.donutScopeIncome'))}
              </button>
              <button type="button" class="chip ${effectiveScope === 'expenses' ? 'active' : ''}" data-scope="expenses">
                ${escapeHtml(tt('viz.donutScopeExpenses'))}
              </button>
            </div>`
          : ''
      }

      <div class="donut-layout">
        <div class="donut-chart-wrap status-${h.level}">
          <svg class="donut-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escapeHtml(tt('appShell.donutAria'))}">
            <circle
              cx="${size / 2}"
              cy="${size / 2}"
              r="${radius}"
              fill="none"
              stroke="var(--border-subtle)"
              stroke-width="${strokeWidth}"
            />
            <g transform="rotate(-90 ${size / 2} ${size / 2})">
              ${segmentsSvg}
            </g>
          </svg>
          <div class="donut-center" id="donut-center">
            <span class="donut-center-label">${escapeHtml(defaultCenterTitle)}</span>
            <strong class="donut-center-value">${escapeHtml(defaultCenterValue)}</strong>
            <span class="donut-center-sub">${defaultCenterSub}</span>
          </div>
        </div>

        <div class="donut-legend">
          ${legendHtml}
        </div>
      </div>
    `;

    // Kapsam geçişi (Gelire Göre / Sadece Giderler)
    container.querySelectorAll('[data-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        donutScope = btn.dataset.scope;
        renderDonut(container, state, breakdown);
      });
    });

    const centerEl = container.querySelector('#donut-center');
    const segEls = container.querySelectorAll('.donut-segment');
    const legEls = container.querySelectorAll('.donut-legend-row');

    function setActive(idx) {
      const slice = slices[idx];
      if (!slice) return;
      const pct = Math.round((slice.amountTry / totalVal) * 100);
      segEls.forEach((s) => s.classList.toggle('active', Number(s.dataset.idx) === idx));
      legEls.forEach((l) => l.classList.toggle('active', Number(l.dataset.idx) === idx));
      centerEl.innerHTML = `
        <span class="donut-center-label">${escapeHtml(slice.label)}</span>
        <strong class="donut-center-value">${escapeHtml(formatMoney(slice.amountTry, state))}</strong>
        <span class="donut-center-sub" style="color:${escapeHtml(slice.color)}; font-weight:700;">${escapeHtml(tt('appShell.pct', { pct }))}</span>
      `;
    }

    function clearActive() {
      segEls.forEach((s) => s.classList.remove('active'));
      legEls.forEach((l) => l.classList.remove('active'));
      centerEl.innerHTML = `
        <span class="donut-center-label">${escapeHtml(defaultCenterTitle)}</span>
        <strong class="donut-center-value">${escapeHtml(defaultCenterValue)}</strong>
        <span class="donut-center-sub">${defaultCenterSub}</span>
      `;
    }

    segEls.forEach((seg) => {
      const idx = Number(seg.dataset.idx);
      seg.addEventListener('mouseenter', () => setActive(idx));
      seg.addEventListener('click', () => setActive(idx));
    });

    legEls.forEach((row) => {
      const idx = Number(row.dataset.idx);
      row.addEventListener('mouseenter', () => setActive(idx));
      row.addEventListener('click', () => setActive(idx));
    });

    container.querySelector('.donut-layout').addEventListener('mouseleave', clearActive);
  }

  App.Features = App.Features || {};
  App.Features.DonutChart = { renderDonut };
})(window);
