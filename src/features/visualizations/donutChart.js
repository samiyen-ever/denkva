/* ==========================================================================
   MaaşAkışı - Pasta / Halka Grafik (Donut) Görselleştirme Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  let donutScope = 'income'; // 'income' (Kalan Bütçe dahil) | 'expenses' (Sadece giderler)

  function renderDonut(container, state, breakdown, health) {
    const { escapeHtml, formatMoney } = App.Utils;
    const { receivedIncomeTry, expectedIncomeTry, totalExpensesTry, remainingTry, categoryFlows } = breakdown;
    const h = health || App.Store.getBudgetHealth();

    if (receivedIncomeTry <= 0 && totalExpensesTry <= 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>${expectedIncomeTry > 0 ? 'Alınan gelir henüz yok (Beklenen: ' + formatMoney(expectedIncomeTry, state) + ')' : 'Pasta grafik için veri bekleniyor'}</strong>
          <p>Alındı durumunda gelir veya harcama eklediğinizde dağılım halka grafikte görünür.</p>
        </div>
      `;
      return;
    }

    // Alınan gelir yoksa otomatik sadece giderler göster
    const effectiveScope = receivedIncomeTry > 0 ? donutScope : 'expenses';
    const slices = categoryFlows.map((c) => ({
      id: c.id,
      label: c.name,
      amountTry: c.amountTry,
      color: c.color,
      alertLevel: c.alertLevel || 'normal',
    }));

    if (effectiveScope === 'income' && remainingTry > 0) {
      const remColor =
        h.level === 'danger' ? '#ef4444' : h.level === 'warning' ? '#f59e0b' : '#10b981';
      slices.push({
        id: 'remaining_slice',
        label: 'Kalan Bütçe',
        amountTry: remainingTry,
        color: remColor,
        alertLevel: h.level === 'danger' ? 'danger' : h.level === 'warning' ? 'warning' : 'normal',
      });
    }

    const totalVal = slices.reduce((sum, s) => sum + s.amountTry, 0);
    if (totalVal <= 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>Bu görünümde henüz gider yok</strong>
          <p>Harcama eklediğinizde kategori dağılımı burada belirecektir.</p>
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

    const defaultCenterTitle = effectiveScope === 'income' ? 'Toplam Dağılım' : 'Toplam Gider';
    const defaultCenterValue = formatMoney(totalVal, state);
    const defaultCenterSub =
      h.level !== 'empty'
        ? `<span class="health-pill ${h.level}" style="margin-top:4px;">${escapeHtml(h.badge)}</span>`
        : `${slices.length} kalem`;

    const limitById =
      App.Hub && App.Hub.getCategoryLimitStatuses
        ? App.Hub.getCategoryLimitStatuses().byId
        : {};

    const legendHtml = slices
      .map((slice, idx) => {
        const pct = Math.round((slice.amountTry / totalVal) * 100);
        const alertTag =
          slice.alertLevel === 'danger'
            ? '<span class="mini-alert danger">Kritik</span>'
            : slice.alertLevel === 'warning'
            ? '<span class="mini-alert warn">Dikkat</span>'
            : '';
        const lim = limitById[slice.id] || null;
        const limitMiniHtml = lim
          ? `<div class="donut-limit-inline">
              <div class="cat-limit-bar-track sm">
                <span class="cat-limit-bar-fill status-${lim.status}" style="width:${lim.barPct}%;"></span>
              </div>
              <span class="cat-limit-inline-meta status-${lim.status}">
                ${
                  lim.status === 'exceeded'
                    ? `Limit aşıldı · +${formatMoney(lim.overTry, state)}`
                    : lim.status === 'warning'
                    ? `Limitin %${lim.pct}'indesin · ${lim.monthDaysLeft} gün kaldı`
                    : `Limit: %${lim.pct} (${formatMoney(lim.limitTry, state)})`
                }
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
                <span class="donut-pct">%${pct}</span>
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
              <span>⏳ <strong>Beklenen Gelir (Fiili dağılıma dahil değil):</strong></span>
              <strong>+${formatMoney(expectedIncomeTry, state)}</strong>
            </div>`
          : ''
      }
      ${
        receivedIncomeTry > 0
          ? `<div class="donut-scope-bar">
              <button type="button" class="chip ${effectiveScope === 'income' ? 'active' : ''}" data-scope="income">
                Alınan Gelire Göre (Kalan Dahil)
              </button>
              <button type="button" class="chip ${effectiveScope === 'expenses' ? 'active' : ''}" data-scope="expenses">
                Sadece Giderler
              </button>
            </div>`
          : ''
      }

      <div class="donut-layout">
        <div class="donut-chart-wrap status-${h.level}">
          <svg class="donut-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Kategori dağılım grafiği">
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
        <span class="donut-center-sub" style="color:${escapeHtml(slice.color)}; font-weight:700;">%${pct}</span>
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
