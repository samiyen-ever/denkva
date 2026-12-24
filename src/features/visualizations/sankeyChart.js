/* ==========================================================================
   MaaşAkışı - Akış Şeması (Sankey) Görselleştirme Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderSankey(container, state, breakdown, health) {
    const { escapeHtml, formatMoney } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const catLabel = (c) => (App.I18n ? App.I18n.translateCategoryName(c) : c ? c.name : '');
    const {
      receivedIncomeTry,
      expectedIncomeTry,
      totalExpensesTry,
      remainingTry,
      overspendTry,
      incomeSources,
      categoryFlows,
    } = breakdown;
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

    // Sol düğümler: Yalnızca fiili alınan gelirler (+ gerekirse bütçe aşımı)
    const receivedSources = incomeSources.filter((src) => !src.isPending);
    const leftNodes = receivedSources.map((src) => ({
      id: src.id,
      label: src.isPrimary && receivedSources.length > 1 ? src.title + ' ★' : src.title,
      amountTry: src.amountTry,
      color: src.isPrimary ? '#2563eb' : '#0ea5e9',
      isPending: false,
    }));

    if (overspendTry > 0) {
      leftNodes.push({
        id: 'overspend_node',
        label: tt('viz.overspendNode'),
        amountTry: overspendTry,
        color: '#ef4444',
        isPending: false,
      });
    }

    // Sağ düğümler (Kategoriler + Kalan Bütçe)
    const rightNodes = categoryFlows.map((cat) => {
      const dispName = catLabel(cat);
      return {
        id: cat.id,
        label: cat.alertLevel === 'danger' ? dispName + ' !' : dispName,
        amountTry: cat.amountTry,
        color: cat.alertLevel === 'danger' ? '#ef4444' : cat.color,
        alertLevel: cat.alertLevel || 'normal',
        isPending: Boolean(cat.isPending),
      };
    });

    if (remainingTry > 0) {
      const remColor =
        h.level === 'danger' ? '#ef4444' : h.level === 'warning' ? '#f59e0b' : '#10b981';
      rightNodes.push({
        id: 'remaining_node',
        label: tt('viz.remainingNode'),
        amountTry: remainingTry,
        color: remColor,
        alertLevel: h.level === 'danger' ? 'danger' : h.level === 'warning' ? 'warning' : 'normal',
        isPending: false,
      });
    }

    const hasAnyPending =
      leftNodes.some((n) => n.isPending) || rightNodes.some((n) => n.isPending);

    const totalFlow = Math.max(receivedIncomeTry, totalExpensesTry, 1);
    const hasMultiLeft = leftNodes.length > 1;

    // SVG boyutları (responsive viewBox)
    const width = 760;
    const nodeWidth = 14;
    const gap = 12;
    const topPad = 20;
    const bottomPad = 20;
    const minNodeH = 18;
    const maxColCount = Math.max(leftNodes.length, rightNodes.length);
    const drawableHeight = Math.max(220, maxColCount * 42);
    const height = drawableHeight + topPad + bottomPad;

    // Bir sütundaki düğümleri orantılı yerleştirir
    function layoutColumn(nodes, x) {
      const totalGap = Math.max(0, nodes.length - 1) * gap;
      const availH = Math.max(100, drawableHeight - totalGap);

      // Minimum yükseklik korumalı ölçekleme
      const rawHeights = nodes.map((n) => Math.max(minNodeH, (n.amountTry / totalFlow) * availH));
      const sumH = rawHeights.reduce((a, b) => a + b, 0);
      const scale = sumH > availH ? availH / sumH : 1;

      const positioned = [];
      let curY = topPad + Math.max(0, (drawableHeight - (sumH * scale + totalGap)) / 2);

      nodes.forEach((n, idx) => {
        const h = Math.max(10, rawHeights[idx] * scale);
        positioned.push({ ...n, x, y: curY, h });
        curY += h + gap;
      });
      return positioned;
    }

    const leftX = 148;
    const midX = Math.round(width / 2 - nodeWidth / 2);
    const rightX = width - 162;

    const leftPos = layoutColumn(leftNodes, leftX);
    const rightPos = layoutColumn(rightNodes, rightX);

    // Düzgün kübik Bézier şerit (ribbon) yolu üretir
    function makeRibbon(x0, y0Top, y0Bot, x1, y1Top, y1Bot) {
      const cx = (x0 + x1) / 2;
      return (
        `M ${x0} ${y0Top} ` +
        `C ${cx} ${y0Top}, ${cx} ${y1Top}, ${x1} ${y1Top} ` +
        `L ${x1} ${y1Bot} ` +
        `C ${cx} ${y1Bot}, ${cx} ${y0Bot}, ${x0} ${y0Bot} Z`
      );
    }

    let ribbonsSvg = '';
    let midNodeSvg = '';

    if (hasMultiLeft) {
      // 3 sütunlu akış: Gelirler -> Toplam Havuz -> Kategoriler & Kalan
      const hubH = Math.min(drawableHeight * 0.78, Math.max(110, rightPos.reduce((s, n) => s + n.h, 0)));
      const hubY = topPad + (drawableHeight - hubH) / 2;
      const hubX = midX;

      // Sol -> Havuz
      let hubLeftCursor = hubY;
      leftPos.forEach((ln, idx) => {
        const shareH = (ln.amountTry / totalFlow) * hubH;
        const d = makeRibbon(
          ln.x + nodeWidth,
          ln.y,
          ln.y + ln.h,
          hubX,
          hubLeftCursor,
          hubLeftCursor + shareH
        );
        const pct = Math.round((ln.amountTry / totalFlow) * 100);
        ribbonsSvg += `
          <path
            class="sankey-ribbon${ln.isPending ? ' pending' : ''}"
            d="${d}"
            fill="${escapeHtml(ln.color)}"
            ${ln.isPending ? `stroke="${escapeHtml(ln.color)}" stroke-dasharray="5 4" stroke-width="1.2"` : ''}
            data-label="${escapeHtml(ln.label)} → ${escapeHtml(tt('viz.totalPool'))}${ln.isPending ? ' (' + escapeHtml(tt('common.expected')) + ')' : ''}"
            data-amount="${escapeHtml(formatMoney(ln.amountTry, state))}"
            data-pct="${escapeHtml(tt('appShell.pct', { pct }))}"
            data-idx="l_${idx}"
          />
        `;
        hubLeftCursor += shareH;
      });

      // Havuz -> Sağ
      let hubRightCursor = hubY;
      rightPos.forEach((rn, idx) => {
        const shareH = (rn.amountTry / totalFlow) * hubH;
        const d = makeRibbon(
          hubX + nodeWidth,
          hubRightCursor,
          hubRightCursor + shareH,
          rn.x,
          rn.y,
          rn.y + rn.h
        );
        const pct = Math.round((rn.amountTry / totalFlow) * 100);
        ribbonsSvg += `
          <path
            class="sankey-ribbon${rn.isPending ? ' pending' : ''}"
            d="${d}"
            fill="${escapeHtml(rn.color)}"
            ${rn.isPending ? `stroke="${escapeHtml(rn.color)}" stroke-dasharray="5 4" stroke-width="1.2"` : ''}
            data-label="${escapeHtml(tt('viz.totalPool'))} → ${escapeHtml(rn.label)}${rn.isPending ? ' (' + escapeHtml(tt('common.upcoming')) + ')' : ''}"
            data-amount="${escapeHtml(formatMoney(rn.amountTry, state))}"
            data-pct="${escapeHtml(tt('appShell.pct', { pct }))}"
            data-idx="r_${idx}"
          />
        `;
        hubRightCursor += shareH;
      });

      midNodeSvg = `
        <rect x="${hubX}" y="${hubY}" width="${nodeWidth}" height="${hubH}" rx="4" fill="var(--accent-600)" />
        <text x="${hubX + nodeWidth / 2}" y="${hubY - 6}" text-anchor="middle" class="sankey-hub-label">${escapeHtml(tt('viz.totalPool'))}</text>
      `;
    } else {
      // 2 sütunlu doğrudan akış: Tek Gelir -> Kategoriler & Kalan
      const src = leftPos[0];
      let srcCursor = src.y;
      rightPos.forEach((rn, idx) => {
        const shareH = (rn.amountTry / totalFlow) * src.h;
        const d = makeRibbon(
          src.x + nodeWidth,
          srcCursor,
          srcCursor + shareH,
          rn.x,
          rn.y,
          rn.y + rn.h
        );
        const pct = Math.round((rn.amountTry / totalFlow) * 100);
        const isPend = src.isPending || rn.isPending;
        ribbonsSvg += `
          <path
            class="sankey-ribbon${isPend ? ' pending' : ''}"
            d="${d}"
            fill="${escapeHtml(rn.color)}"
            ${isPend ? `stroke="${escapeHtml(rn.color)}" stroke-dasharray="5 4" stroke-width="1.2"` : ''}
            data-label="${escapeHtml(src.label)} → ${escapeHtml(rn.label)}${rn.isPending ? ' (' + escapeHtml(tt('common.upcoming')) + ')' : src.isPending ? ' (' + escapeHtml(tt('appShell.expectedIncomeParen')) + ')' : ''}"
            data-amount="${escapeHtml(formatMoney(rn.amountTry, state))}"
            data-pct="${escapeHtml(tt('appShell.pct', { pct }))}"
            data-idx="r_${idx}"
          />
        `;
        srcCursor += shareH;
      });
    }

    function truncate(str, max) {
      return str.length > max ? str.slice(0, max - 1) + '…' : str;
    }

    const leftNodesSvg = leftPos
      .map((ln) => {
        const midY = ln.y + ln.h / 2;
        return `
          <rect x="${ln.x}" y="${ln.y}" width="${nodeWidth}" height="${ln.h}" rx="4" fill="${escapeHtml(ln.color)}" ${ln.isPending ? `fill-opacity="0.4" stroke="${escapeHtml(ln.color)}" stroke-width="1.8" stroke-dasharray="3 2"` : ''} />
          <text x="${ln.x - 10}" y="${midY - 3}" text-anchor="end" class="sankey-node-title${ln.isPending ? ' sankey-pending-text' : ''}">${escapeHtml(truncate(ln.label, 18))}</text>
          <text x="${ln.x - 10}" y="${midY + 12}" text-anchor="end" class="sankey-node-value">${escapeHtml(formatMoney(ln.amountTry, state))}</text>
        `;
      })
      .join('');

    const rightNodesSvg = rightPos
      .map((rn) => {
        const midY = rn.y + rn.h / 2;
        const pct = Math.round((rn.amountTry / totalFlow) * 100);
        const alertClass = rn.alertLevel === 'danger' ? ' sankey-alert-danger' : rn.alertLevel === 'warning' ? ' sankey-alert-warn' : '';
        return `
          <rect x="${rn.x}" y="${rn.y}" width="${nodeWidth}" height="${rn.h}" rx="4" fill="${escapeHtml(rn.color)}" class="${alertClass}" ${rn.isPending ? `fill-opacity="0.4" stroke="${escapeHtml(rn.color)}" stroke-width="1.8" stroke-dasharray="3 2"` : ''} />
          <text x="${rn.x + nodeWidth + 10}" y="${midY - 3}" text-anchor="start" class="sankey-node-title${alertClass}${rn.isPending ? ' sankey-pending-text' : ''}">${escapeHtml(truncate(rn.label, 18))}</text>
          <text x="${rn.x + nodeWidth + 10}" y="${midY + 12}" text-anchor="start" class="sankey-node-value">${escapeHtml(formatMoney(rn.amountTry, state))} (${escapeHtml(tt('appShell.pct', { pct }))})</text>
        `;
      })
      .join('');

    const defaultInfoHtml =
      h.level !== 'empty'
        ? `<span><strong>${escapeHtml(h.headline)}</strong> · ${escapeHtml(tt('viz.tapHint'))}</span>
           <span class="health-pill ${h.level}">${escapeHtml(tt('viz.cycleSpendPill', { cycle: h.cycleProgressPct, spend: h.rawSpendPct || 0 }))}</span>`
        : `<span>${escapeHtml(tt('viz.tapHint'))}</span>`;

    const legendPendingHtml = hasAnyPending
      ? `<div class="sankey-legend-strip">
          <span><i class="sankey-swatch solid"></i> ${escapeHtml(tt('viz.legendSolid'))}</span>
          <span><i class="sankey-swatch pending"></i> ${escapeHtml(tt('viz.legendPending'))}</span>
        </div>`
      : '';

    const expectedStripHtml =
      expectedIncomeTry > 0
        ? `<div class="hero-expected-note" style="margin:0 0 8px;">
            <span><strong>${escapeHtml(tt('viz.expectedExcluded'))}</strong></span>
            <strong>+${formatMoney(expectedIncomeTry, state)}</strong>
          </div>`
        : '';

    container.innerHTML = `
      ${expectedStripHtml}
      <div class="viz-info-bar status-${h.level}" id="sankey-info-bar">
        ${defaultInfoHtml}
      </div>
      ${legendPendingHtml}
      <div class="sankey-scroll">
        <svg class="sankey-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(tt('appShell.sankeyAria'))}">
          <g class="sankey-ribbons">${ribbonsSvg}</g>
          <g class="sankey-nodes">
            ${leftNodesSvg}
            ${midNodeSvg}
            ${rightNodesSvg}
          </g>
        </svg>
      </div>
    `;

    const infoBar = container.querySelector('#sankey-info-bar');
    const ribbons = container.querySelectorAll('.sankey-ribbon');

    function highlightRibbon(target) {
      ribbons.forEach((r) => r.classList.toggle('active', r === target));
      infoBar.innerHTML = `
        <strong>${escapeHtml(target.dataset.label)}</strong>
        <span class="viz-info-badge">${escapeHtml(target.dataset.amount)} · ${escapeHtml(target.dataset.pct)}</span>
      `;
    }

    ribbons.forEach((r) => {
      r.addEventListener('mouseenter', () => highlightRibbon(r));
      r.addEventListener('click', () => highlightRibbon(r));
    });
  }

  App.Features = App.Features || {};
  App.Features.SankeyChart = { renderSankey };
})(window);
