/* ==========================================================================
   MaaşAkışı - Faz 10: Varlık & Kartlar (Net Servet, 4 Türlü Hesap, Transfer, Alacaklarım)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const ACCOUNT_TYPES = {
    bank: { label: 'Vadesiz Banka', icon: '🏦', short: 'Banka' },
    cash: { label: 'Nakit Cüzdan', icon: '💵', short: 'Nakit' },
    investment: { label: 'Yatırım / Birikim', icon: '📈', short: 'Yatırım' },
    credit_card: { label: 'Kredi Kartı', icon: '💳', short: 'Kredi Kartı' },
  };

  let activeNwResizeObserver = null;

  function formatCompactNwAxis(tryVal, state) {
    if (App.Utils.isPrivacyMode && App.Utils.isPrivacyMode()) return '•••';
    const val = App.Utils.fromTry(tryVal, state.currency, state.rates);
    const sym = (App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY).symbol;
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1000000) return `${sign}${(abs / 1000000).toFixed(1).replace('.', ',')}M ${sym}`;
    if (abs >= 1000) {
      const k = abs / 1000;
      const kStr = k >= 10 ? String(Math.round(k)) : k.toFixed(1).replace('.0', '').replace('.', ',');
      return `${sign}${kStr}B ${sym}`;
    }
    return `${sign}${Math.round(abs)} ${sym}`;
  }

  function shortPeriodLabel(label) {
    const s = String(label || '').trim();
    if (!s || s === 'Şimdi') return 'Şimdi';
    return s.split(/\s+/)[0].slice(0, 7);
  }

  // Yumuşatılmış kübik Bézier yolu (aşırı taşmayı önleyen gerilim kontrolü)
  function buildSmoothBezierPath(coords, minClampY, maxClampY) {
    if (coords.length === 0) return '';
    if (coords.length === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    const clampY = (y) => Math.min(maxClampY, Math.max(minClampY, y));
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[i - 1] || coords[i];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[i + 2] || p2;
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function buildNetWorthTrendShell(points, state) {
    if (!Array.isArray(points) || points.length < 3) return '';
    const { escapeHtml, formatMoney } = App.Utils;
    const first = points[0];
    const last = points[points.length - 1];

    return `
      <div class="nw-trend-box">
        <div class="nw-trend-head">
          <span class="nw-trend-title">Aydan Aya Net Servet Gidişi</span>
          <span class="nw-trend-range">${escapeHtml(first.label)} → ${escapeHtml(last.label)}</span>
        </div>
        <div id="nw-chart-host" class="nw-chart-host">
          <div class="nw-chart-svg-slot"></div>
          <div class="chart-tooltip hidden" role="status" aria-live="polite"></div>
        </div>
        <div class="nw-trend-foot">
          <span>${escapeHtml(first.label)}: <strong>${formatMoney(first.netWorthTry, state)}</strong></span>
          <span>${escapeHtml(last.label)}: <strong>${formatMoney(last.netWorthTry, state)}</strong></span>
        </div>
      </div>
    `;
  }

  function mountNetWorthChart(hostEl, points, state) {
    if (!hostEl || !Array.isArray(points) || points.length < 3) return;
    const slot = hostEl.querySelector('.nw-chart-svg-slot');
    const tip = hostEl.querySelector('.chart-tooltip');
    if (!slot || !tip) return;
    const { escapeHtml, formatMoney } = App.Utils;
    const isPriv = App.Utils.isPrivacyMode && App.Utils.isPrivacyMode();

    function drawAtWidth(rawWidth) {
      const W = Math.max(260, Math.round(rawWidth || 520));
      const H = 148;
      const padL = 54;
      const padR = 18;
      const padT = 16;
      const padB = 28;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const vals = points.map((p) => Number(p.netWorthTry) || 0);
      const rawMin = Math.min.apply(null, vals);
      const rawMax = Math.max.apply(null, vals);
      const rawSpan = rawMax - rawMin;
      const padVal = rawSpan > 0 ? rawSpan * 0.16 : Math.max(1000, Math.abs(rawMax) * 0.15);
      const minV = rawMin - padVal;
      const maxV = rawMax + padVal;
      const span = Math.max(1, maxV - minV);

      const yAt = (v) => padT + ((maxV - v) / span) * plotH;
      const baseLineY = padT + plotH;

      const coords = points.map((p, i) => {
        const x = padL + (i / (points.length - 1)) * plotW;
        const y = yAt(Number(p.netWorthTry) || 0);
        const prev = i > 0 ? Number(points[i - 1].netWorthTry) || 0 : null;
        let pctChange = null;
        if (prev !== null && Math.abs(prev) > 0.01) {
          pctChange = ((Number(p.netWorthTry) - prev) / Math.abs(prev)) * 100;
        }
        return { x, y, p, pctChange };
      });

      const linePath = buildSmoothBezierPath(coords, padT, baseLineY);
      const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseLineY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baseLineY.toFixed(1)} Z`;

      const first = points[0];
      const last = points[points.length - 1];
      const isUp = last.netWorthTry >= first.netWorthTry;
      const strokeColor = isUp ? '#10b981' : '#ef4444';
      const uid = 'nwc_' + Math.random().toString(36).slice(2, 7);

      // 3 hafif yatay kılavuz çizgisi
      const gridTicks = [maxV, (maxV + minV) / 2, minV].map((val) => {
        const gy = yAt(val);
        return `
          <line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}"
            stroke="var(--border-subtle)" stroke-opacity="0.65" stroke-dasharray="3 4" stroke-width="1" />
          <text x="${padL - 8}" y="${(gy + 3.5).toFixed(1)}" text-anchor="end" class="nw-axis-lbl">${escapeHtml(formatCompactNwAxis(val, state))}</text>
        `;
      });

      // Akıllı ay etiketi seyreltme
      const maxLabels = Math.max(3, Math.floor(plotW / 62));
      const labelStep = Math.max(1, Math.ceil(coords.length / maxLabels));
      const monthLabelsSvg = coords
        .map((c, idx) => {
          const isEdge = idx === 0 || idx === coords.length - 1;
          if (!isEdge && idx % labelStep !== 0) return '';
          if (idx > 0 && idx < coords.length - 1 && coords[coords.length - 1].x - c.x < 46) return '';
          const anchor = idx === 0 ? 'start' : idx === coords.length - 1 ? 'end' : 'middle';
          return `<text x="${c.x.toFixed(1)}" y="${H - 7}" text-anchor="${anchor}" class="nw-axis-lbl${c.p.isCurrent ? ' is-now' : ''}">${escapeHtml(shortPeriodLabel(c.p.label))}</text>`;
        })
        .join('');

      slot.innerHTML = `
        <svg class="nw-trend-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Aydan aya Net Servet gidiş grafiği">
          <defs>
            <linearGradient id="${uid}_grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.26" />
              <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.01" />
            </linearGradient>
          </defs>
          ${gridTicks.join('')}
          <path d="${areaPath}" fill="url(#${uid}_grad)" />
          <path d="${linePath}" fill="none" stroke="${strokeColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
          ${monthLabelsSvg}
          ${coords
            .map(
              (c, idx) => `
                <g class="chart-hit-node" data-nw-pt="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(c.p.label + ': ' + formatMoney(c.p.netWorthTry, state))}">
                  ${
                    idx === coords.length - 1
                      ? `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="9" fill="${strokeColor}" opacity="0.18" />`
                      : ''
                  }
                  <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${idx === coords.length - 1 ? 5 : 4}" fill="${strokeColor}" stroke="var(--bg-surface)" stroke-width="2" />
                  <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="15" fill="transparent" />
                </g>
              `
            )
            .join('')}
        </svg>
      `;

      function showTip(idx) {
        const c = coords[idx];
        if (!c) return;
        let deltaHtml = '';
        if (c.pctChange !== null) {
          const isPos = c.pctChange >= 0;
          const pctStr = isPriv
            ? '•••'
            : `${isPos ? '+' : ''}%${Math.abs(c.pctChange).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
          deltaHtml = `<div class="chart-tip-sub" style="color:${isPos ? 'var(--success)' : 'var(--danger)'}; font-weight:700;">${isPos ? '▲' : '▼'} ${escapeHtml(pctStr)} önceki aya göre</div>`;
        } else {
          deltaHtml = '<div class="chart-tip-sub">Başlangıç dönemi</div>';
        }
        tip.innerHTML = `
          <div class="chart-tip-title">${escapeHtml(c.p.label)}</div>
          <strong class="chart-tip-val">${escapeHtml(formatMoney(c.p.netWorthTry, state))}</strong>
          ${deltaHtml}
        `;
        tip.classList.remove('hidden');
        const leftPct = Math.min(82, Math.max(18, (c.x / W) * 100));
        const topPct = Math.min(72, Math.max(12, (c.y / H) * 100));
        tip.style.left = leftPct + '%';
        tip.style.top = topPct + '%';
      }

      function hideTip() {
        tip.classList.add('hidden');
      }

      slot.querySelectorAll('[data-nw-pt]').forEach((node) => {
        const idx = Number(node.dataset.nwPt);
        node.addEventListener('mouseenter', () => showTip(idx));
        node.addEventListener('focus', () => showTip(idx));
        node.addEventListener('click', (e) => {
          e.stopPropagation();
          showTip(idx);
        });
        node.addEventListener('mouseleave', hideTip);
        node.addEventListener('blur', hideTip);
      });
      hostEl.addEventListener('mouseleave', hideTip);
    }

    drawAtWidth(hostEl.clientWidth || 520);

    if (activeNwResizeObserver) {
      activeNwResizeObserver.disconnect();
      activeNwResizeObserver = null;
    }
    if (typeof ResizeObserver !== 'undefined') {
      let lastW = Math.round(hostEl.clientWidth || 520);
      activeNwResizeObserver = new ResizeObserver((entries) => {
        if (!hostEl.isConnected) {
          activeNwResizeObserver.disconnect();
          activeNwResizeObserver = null;
          return;
        }
        const nwW = Math.round((entries[0] && entries[0].contentRect.width) || hostEl.clientWidth || 520);
        if (nwW >= 200 && Math.abs(nwW - lastW) >= 4) {
          lastW = nwW;
          drawAtWidth(nwW);
        }
      });
      activeNwResizeObserver.observe(hostEl);
    }
  }

  function renderAssetsAndCardsView(container) {
    if (!container) return;
    const snap = App.Hub.getSnapshot();
    const { state, accountsSummary: accSum, receivablesSummary: recSum, netWorthSummary: nw } = snap;
    const { escapeHtml, formatMoney, formatAssetAmount, formatDateTr } = App.Utils;
    const { renderIcon } = App.Icons;

    const alloc = nw.allocation;
    const allocBarHtml =
      alloc.total > 0
        ? `
          <div class="nw-alloc-wrap" id="nw-alloc-wrap">
            <div class="nw-alloc-head">
              <span class="nw-alloc-title">Varlık Dağılımı</span>
              <span id="nw-alloc-active-readout" class="nw-alloc-readout">Detay için çubuğa dokun</span>
            </div>
            <div class="nw-alloc-bar" role="img" aria-label="Varlık dağılımı: TL %${alloc.tryPct}, Döviz %${alloc.fxPct}, Gram Altın %${alloc.goldPct}">
              ${alloc.tryPct > 0 ? `<button type="button" class="nw-alloc-seg seg-try" data-alloc-key="try" style="flex:${alloc.tryTotal};" title="TL: %${alloc.tryPct} (${escapeHtml(formatMoney(alloc.tryTotal, state))})" aria-label="TL %${alloc.tryPct}"></button>` : ''}
              ${alloc.fxPct > 0 ? `<button type="button" class="nw-alloc-seg seg-fx" data-alloc-key="fx" style="flex:${alloc.fxTotal};" title="Döviz: %${alloc.fxPct} (${escapeHtml(formatMoney(alloc.fxTotal, state))})" aria-label="Döviz %${alloc.fxPct}"></button>` : ''}
              ${alloc.goldPct > 0 ? `<button type="button" class="nw-alloc-seg seg-gold" data-alloc-key="gold" style="flex:${alloc.goldTotal};" title="Gram Altın: %${alloc.goldPct} (${escapeHtml(formatMoney(alloc.goldTotal, state))})" aria-label="Gram Altın %${alloc.goldPct}"></button>` : ''}
            </div>
            <div class="nw-alloc-legend">
              <span class="nw-alloc-item" data-alloc-legend="try"><i class="nw-dot seg-try"></i> TL <strong>%${alloc.tryPct}</strong> <em>(${formatMoney(alloc.tryTotal, state)})</em></span>
              <span class="nw-alloc-item" data-alloc-legend="fx"><i class="nw-dot seg-fx"></i> Döviz <strong>%${alloc.fxPct}</strong> <em>(${formatMoney(alloc.fxTotal, state)})</em></span>
              <span class="nw-alloc-item" data-alloc-legend="gold"><i class="nw-dot seg-gold"></i> Gram Altın <strong>%${alloc.goldPct}</strong> <em>(${formatMoney(alloc.goldTotal, state)})</em></span>
            </div>
          </div>
        `
        : '';

    const sparklineHtml = nw.hasTrend ? buildNetWorthTrendShell(nw.trendPoints, state) : '';

    const canTransfer =
      accSum.count >= 2 &&
      accSum.items.some((a) => a.type !== 'credit_card');

    function renderAccountRow(acc) {
      const meta = ACCOUNT_TYPES[acc.type] || ACCOUNT_TYPES.bank;

      if (acc.type === 'credit_card') {
        const ci = acc.cycleInfo;
        const stmtText = ci
          ? ci.daysToStatement === 0
            ? 'Bugün hesap kesim günü'
            : `Kesime ${ci.daysToStatement} gün var (${ci.statementDateLabel})`
          : `Kesim: Ayın ${acc.statementDay}'i`;
        const dueText = ci
          ? ci.daysToDue === 0
            ? 'Son ödeme: Bugün!'
            : `Son ödeme: ${ci.dueDateLabel} (${ci.daysToDue} gün)`
          : `Son ödeme: Ayın ${acc.dueDay}'i`;
        const usageColor =
          acc.usagePct >= 80 ? 'var(--danger)' : acc.usagePct >= 50 ? 'var(--warning)' : 'var(--accent-600)';
        const hasSource = accSum.items.some((a) => a.type !== 'credit_card');

        return `
          <div class="asset-item-card is-credit-card">
            <div class="asset-item-top">
              <div class="asset-item-title-wrap">
                <span class="asset-type-icon">${meta.icon}</span>
                <div style="min-width:0;">
                  <div class="item-title">
                    <span>${escapeHtml(acc.name)}</span>
                    <span class="asset-type-pill">${meta.short}</span>
                  </div>
                  <div class="item-meta">${escapeHtml(stmtText)} · ${escapeHtml(dueText)}</div>
                </div>
              </div>
              <div class="asset-item-actions">
                ${
                  acc.unbilledDebtTry > 0
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-action="cut-statement" data-id="${acc.id}" title="Mevcut dönem harcamalarını kesilmiş ekstreye aktar">Ekstreyi Kes</button>`
                    : ''
                }
                ${
                  acc.debtTry > 0 && hasSource
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-action="pay-card" data-id="${acc.id}" title="Banka veya nakitten ekstre öde">Ekstre Öde</button>`
                    : ''
                }
                <button type="button" class="btn-icon-sm" data-action="edit-acc" data-id="${acc.id}" title="Düzenle">${renderIcon('edit', 15)}</button>
                <button type="button" class="btn-icon-sm danger" data-action="delete-acc" data-id="${acc.id}" title="Sil">${renderIcon('trash', 15)}</button>
              </div>
            </div>

            <div class="cc-metrics-row">
              <div class="cc-metric">
                <span class="item-meta">${acc.billedDebtTry > 0 ? 'Kesilmiş Ekstre' : 'Güncel Borç'}</span>
                <strong style="color:${acc.debtTry > 0 ? 'var(--danger)' : 'var(--success)'};">${formatMoney(acc.billedDebtTry > 0 ? acc.billedDebtTry : acc.debtTry, state)}</strong>
                ${
                  acc.billedDebtTry > 0
                    ? `<span class="item-meta" style="font-size:0.7rem;">Güncel dönem: ${formatMoney(acc.unbilledDebtTry, state)}</span>`
                    : ''
                }
              </div>
              <div class="cc-metric">
                <span class="item-meta">Kalan Limit</span>
                <strong>${formatMoney(acc.remainingLimitTry, state)}</strong>
              </div>
              <div class="cc-metric">
                <span class="item-meta">Toplam Limit</span>
                <span>${formatMoney(acc.limitTry, state)}</span>
              </div>
            </div>

            ${
              acc.limitTry > 0
                ? `<div class="cc-limit-bar-wrap">
                    <div class="cc-limit-bar-track">
                      <span class="cc-limit-bar-fill" style="width:${acc.usagePct}%; background:${usageColor};"></span>
                    </div>
                    <span class="item-meta">%${acc.usagePct} kullanım</span>
                  </div>`
                : ''
            }
            ${
              Array.isArray(acc.cardInstallments) && acc.cardInstallments.length > 0
                ? `<details class="cc-inst-box">
                    <summary class="cc-inst-summary">
                      <span>Dönem içi: <strong>${formatMoney(acc.debtTry, state)}</strong> · Gelecek taksitler: <strong>${formatMoney(acc.futureInstallmentsTry, state)}</strong> (${acc.cardInstallments.length} aktif plan)</span>
                      <span class="plan-guide-chevron">Detay ▾</span>
                    </summary>
                    <div class="cc-inst-list">
                      ${acc.cardInstallments
                        .map(
                          (ci) => `
                        <div class="cc-inst-row">
                          <div class="cc-inst-row-info">
                            <strong>${escapeHtml(ci.title)}</strong>
                            <span>${ci.currentInstallment}/${ci.installmentCount} · ${formatMoney(ci.monthlyAmountTry, state)}/ay · Kalan ${formatMoney(ci.futureBlockedTry, state)}</span>
                          </div>
                          <button type="button" class="btn-icon-sm danger" data-action="delete-cc-inst" data-id="${ci.id}" title="Taksit planını sil / iptal et">${renderIcon('trash', 14)}</button>
                        </div>
                      `
                        )
                        .join('')}
                    </div>
                  </details>`
                : ''
            }
          </div>
        `;
      }

      const isFxOrGold = acc.type === 'investment' && acc.assetType && acc.assetType !== 'TRY';
      const subText = isFxOrGold
        ? `${formatAssetAmount(acc.assetType, acc.assetAmount)} · Canlı kur karşılığı`
        : meta.label;
      const isPriv = App.Utils.isPrivacyMode && App.Utils.isPrivacyMode();
      let pnlBadgeHtml = '';
      if (isFxOrGold && acc.costBasisTry > 0 && acc.gainTry !== null) {
        const isPos = acc.gainTry >= 0;
        const pctTxt = isPriv ? '•••' : `${isPos ? '+' : ''}%${acc.gainPct}`;
        const amtTxt = isPriv ? '••••' : `${isPos ? '+' : ''}${formatMoney(acc.gainTry, state)}`;
        pnlBadgeHtml = `<span class="asset-pnl-pill ${isPos ? 'pos' : 'neg'}" title="Alış maliyetine göre canlı kâr / zarar">${isPos ? '📈' : '📉'} ${escapeHtml(pctTxt)} (${escapeHtml(amtTxt)})</span>`;
      }

      return `
        <div class="asset-item-card">
          <div class="asset-item-top">
            <div class="asset-item-title-wrap">
              <span class="asset-type-icon">${meta.icon}</span>
              <div style="min-width:0;">
                <div class="item-title">
                  <span>${escapeHtml(acc.name)}</span>
                  <span class="asset-type-pill">${escapeHtml(isFxOrGold ? acc.assetType === 'GOLD' ? 'Gram Altın' : acc.assetType : meta.short)}</span>
                  ${pnlBadgeHtml}
                </div>
                <div class="item-meta">${escapeHtml(subText)}</div>
              </div>
            </div>
            <div class="asset-item-right">
              <strong class="item-amount ${acc.liveValueTry < 0 ? 'expense' : 'income'}">${formatMoney(acc.liveValueTry, state)}</strong>
              <button type="button" class="btn-icon-sm" data-action="edit-acc" data-id="${acc.id}" title="Düzenle">${renderIcon('edit', 15)}</button>
              <button type="button" class="btn-icon-sm danger" data-action="delete-acc" data-id="${acc.id}" title="Sil">${renderIcon('trash', 15)}</button>
            </div>
          </div>
        </div>
      `;
    }

    const accountsBodyHtml =
      accSum.count === 0
        ? `
          <div class="empty-state" style="padding:18px 12px;">
            <strong>Henüz hesap veya kart eklenmedi</strong>
            <p>Vadesiz banka, nakit cüzdan, döviz/altın yatırımı veya kredi kartı ekleyerek Net Servet'ini ve kesim tarihlerini takip et.</p>
            <div class="asset-quick-chips">
              <button type="button" class="chip" data-quick-acc-type="bank">🏦 + Vadesiz Banka</button>
              <button type="button" class="chip" data-quick-acc-type="cash">💵 + Nakit Cüzdan</button>
              <button type="button" class="chip" data-quick-acc-type="investment">📈 + Altın / Döviz</button>
              <button type="button" class="chip" data-quick-acc-type="credit_card">💳 + Kredi Kartı</button>
            </div>
          </div>
        `
        : `<div class="assets-list-stack">${accSum.items.map(renderAccountRow).join('')}</div>`;

    // Alacaklarım: boşken kompakt cam kart
    const receivablesCardHtml =
      recSum.openCount === 0
        ? `<section class="card" style="padding:12px;">
            ${App.UI.renderEmptyState({
              iconName: 'wallet',
              title: 'Açık alacak yok',
              desc:
                recSum.collectedCount > 0
                  ? `${recSum.collectedCount} alacak tahsil edildi · Yeni beklediğin ödemeyi buradan ekleyebilirsin.`
                  : 'Arkadaşlarından veya işten beklediğin ödemeleri ayrı olarak takip edebilirsin.',
              actionId: 'add-receivable-btn',
              actionLabel: '+ Alacak Ekle',
              compact: true,
            })}
          </section>`
        : `
          <section class="card">
            <div class="card-header" style="margin-bottom:10px;">
              <div>
                <h2 class="card-title">🤝 Alacaklarım <span class="asset-type-pill">${recSum.openCount} açık</span></h2>
                <p class="card-subtitle">
                  Toplam açık alacak: <strong>${formatMoney(recSum.openTotalTry, state)}</strong>${recSum.collectedCount > 0 ? ` · ${recSum.collectedCount} tahsil edildi` : ''}
                </p>
              </div>
              <button type="button" id="add-receivable-btn" class="btn btn-secondary btn-sm">
                ${renderIcon('plus', 14)} Alacak Ekle
              </button>
            </div>
            <div class="list-stack">
              ${recSum.openItems
                .map(
                  (rec) => `
                  <div class="list-item">
                    <div style="min-width:0;">
                      <div class="item-title">${escapeHtml(rec.title)}</div>
                      <div class="item-meta">
                        ${rec.expectedDate ? 'Beklenen tarih: ' + escapeHtml(formatDateTr(rec.expectedDate)) : 'Tarih belirtilmedi'}
                      </div>
                    </div>
                    <div class="list-item-right">
                      <strong class="item-amount income">+${formatMoney(rec.amountTry, state)}</strong>
                      <button type="button" class="btn btn-primary btn-sm" data-action="collect-rec" data-id="${rec.id}">
                        ✓ Tahsil Edildi
                      </button>
                      <button type="button" class="btn-icon-sm" data-action="edit-rec" data-id="${rec.id}" title="Düzenle">${renderIcon('edit', 15)}</button>
                      <button type="button" class="btn-icon-sm danger" data-action="delete-rec" data-id="${rec.id}" title="Sil">${renderIcon('trash', 15)}</button>
                    </div>
                  </div>
                `
                )
                .join('')}
            </div>
          </section>
        `;

    container.innerHTML = `
      <!-- Net Servet Özeti (Üst Şerit) -->
      <section class="card net-worth-card">
        <div class="nw-header-row">
          <div>
            <span class="hero-kicker">Net Servet Özeti</span>
            <strong class="nw-main-val" style="color:${nw.netWorthTry < 0 ? 'var(--danger)' : nw.netWorthTry > 0 ? 'var(--success)' : 'var(--text-primary)'};">
              ${formatMoney(nw.netWorthTry, state)}
            </strong>
          </div>
          <div class="nw-totals-pills">
            <div class="nw-mini-pill">
              <span>Eldeki Varlık</span>
              <strong style="color:var(--success);">${formatMoney(nw.totalAssetsTry, state)}</strong>
            </div>
            <div class="nw-mini-pill">
              <span>Toplam Borç</span>
              <strong style="color:${nw.totalLiabilitiesTry > 0 ? 'var(--danger)' : 'var(--text-secondary)'};">${formatMoney(nw.totalLiabilitiesTry, state)}</strong>
            </div>
          </div>
        </div>

        ${
          nw.pendingReceivablesTry > 0
            ? `<div class="nw-pending-rec-note">
                <span>⏳ Bekleyen alacak: <strong>${formatMoney(nw.pendingReceivablesTry, state)}</strong></span>
                <span class="nw-pending-rec-sep">·</span>
                <span>Tahsil edilince varlıklara eklenir</span>
              </div>`
            : ''
        }

        <div class="nw-breakdown-grid">
          <div class="nw-break-cell">
            <span>Hesaplar</span>
            <strong>+${formatMoney(nw.accountsTotalTry, state)}</strong>
          </div>
          <div class="nw-break-cell ${nw.includeJars ? '' : 'is-excluded'}">
            <span>Kavanozlar${nw.includeJars ? '' : ' (Hariç)'}</span>
            <strong>${nw.includeJars ? '+' : ''}${formatMoney(nw.jarsTotalTry, state)}</strong>
          </div>
          <div class="nw-break-cell">
            <span>Aktif Borçlar</span>
            <strong style="color:${nw.activeDebtsTry > 0 ? 'var(--danger)' : 'var(--text-secondary)'};">-${formatMoney(nw.activeDebtsTry, state)}</strong>
          </div>
          <div class="nw-break-cell">
            <span>Kredi Kartları</span>
            <strong style="color:${nw.creditCardDebtsTry > 0 ? 'var(--danger)' : 'var(--text-secondary)'};">-${formatMoney(nw.creditCardDebtsTry, state)}</strong>
          </div>
        </div>

        <label class="nw-jars-toggle-row">
          <input id="nw-include-jars-toggle" type="checkbox" ${nw.includeJars ? 'checked' : ''} />
          <span>
            <strong>Kavanozları net servete ayrıca ekle</strong>
            <small>Tampon & Hedef paran banka hesabında zaten yazılıysa çift sayımı önlemek için kapat.</small>
          </span>
        </label>

        ${allocBarHtml}
        ${sparklineHtml}
      </section>

      <!-- 4 Türlü Hesap & Kart Yönetimi -->
      <section class="card">
        <div class="card-header" style="margin-bottom:12px;">
          <div>
            <h2 class="card-title">${renderIcon('credit-card', 18)} Hesaplar & Kartlar</h2>
            <p class="card-subtitle">Banka, nakit cüzdan, döviz/altın yatırımı ve kredi kartı kesim takibi</p>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${
              canTransfer
                ? `<button type="button" id="open-transfer-btn" class="btn btn-secondary btn-sm">
                    ${renderIcon('shuffle', 14)} Transfer Yap
                  </button>`
                : ''
            }
            <button type="button" id="add-account-btn" class="btn btn-primary btn-sm">
              ${renderIcon('plus', 15)} Hesap / Kart Ekle
            </button>
          </div>
        </div>
        ${accountsBodyHtml}
      </section>

      <!-- Alacaklarım -->
      ${receivablesCardHtml}
    `;

    // Olay dinleyicileri
    if (nw.hasTrend) {
      mountNetWorthChart(container.querySelector('#nw-chart-host'), nw.trendPoints, state);
    }

    const allocWrap = container.querySelector('#nw-alloc-wrap');
    if (allocWrap && alloc.total > 0) {
      const readout = allocWrap.querySelector('#nw-alloc-active-readout');
      const allocMeta = {
        try: { label: 'TL', pct: alloc.tryPct, val: formatMoney(alloc.tryTotal, state) },
        fx: { label: 'Döviz', pct: alloc.fxPct, val: formatMoney(alloc.fxTotal, state) },
        gold: { label: 'Gram Altın', pct: alloc.goldPct, val: formatMoney(alloc.goldTotal, state) },
      };
      const highlightKey = (key) => {
        allocWrap.querySelectorAll('[data-alloc-key]').forEach((el) => {
          el.classList.toggle('is-active', Boolean(key) && el.dataset.allocKey === key);
          el.classList.toggle('is-dim', Boolean(key) && el.dataset.allocKey !== key);
        });
        allocWrap.querySelectorAll('[data-alloc-legend]').forEach((el) => {
          el.classList.toggle('is-active', Boolean(key) && el.dataset.allocLegend === key);
        });
        if (readout) {
          if (key && allocMeta[key]) {
            const m = allocMeta[key];
            readout.innerHTML = `<strong>${escapeHtml(m.label)}: %${m.pct}</strong> · ${escapeHtml(m.val)}`;
          } else {
            readout.textContent = 'Detay için çubuğa dokun';
          }
        }
      };
      allocWrap.querySelectorAll('[data-alloc-key]').forEach((seg) => {
        const k = seg.dataset.allocKey;
        seg.addEventListener('mouseenter', () => highlightKey(k));
        seg.addEventListener('focus', () => highlightKey(k));
        seg.addEventListener('click', () => highlightKey(k));
      });
      allocWrap.querySelectorAll('[data-alloc-legend]').forEach((leg) => {
        const k = leg.dataset.allocLegend;
        leg.addEventListener('mouseenter', () => highlightKey(k));
        leg.addEventListener('click', () => highlightKey(k));
      });
      allocWrap.addEventListener('mouseleave', () => highlightKey(null));
    }

    const jarsToggle = container.querySelector('#nw-include-jars-toggle');
    if (jarsToggle) {
      jarsToggle.addEventListener('change', () => {
        App.Store.toggleNetWorthIncludeJars(jarsToggle.checked);
      });
    }

    const addAccBtn = container.querySelector('#add-account-btn');
    if (addAccBtn) {
      addAccBtn.addEventListener('click', () => openAccountModal(null, 'bank'));
    }

    const transferBtn = container.querySelector('#open-transfer-btn');
    if (transferBtn) {
      transferBtn.addEventListener('click', () => openTransferModal(null));
    }

    container.querySelectorAll('[data-quick-acc-type]').forEach((btn) => {
      btn.addEventListener('click', () => openAccountModal(null, btn.dataset.quickAccType));
    });

    container.querySelectorAll('[data-action="cut-statement"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = App.Store.cutCreditCardStatement(btn.dataset.id);
        if (!res) return;
        App.UI.showToast(
          `🧾 ${res.cardName} ekstresi kesildi (${formatMoney(res.billedDebtTry, App.Store.getState())}).`,
          {
            actionLabel: 'Geri Al',
            duration: 5000,
            onAction: () => {
              App.Store.undoCutCreditCardStatement(res.undo);
              App.UI.showToast('Ekstre kesimi geri alındı.');
            },
          }
        );
      });
    });

    container.querySelectorAll('[data-action="pay-card"]').forEach((btn) => {
      btn.addEventListener('click', () => openTransferModal(btn.dataset.id));
    });

    container.querySelectorAll('[data-action="edit-acc"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const acc = (state.accounts || []).find((a) => a.id === btn.dataset.id);
        if (acc) openAccountModal(acc, acc.type);
      });
    });

    container.querySelectorAll('[data-action="delete-acc"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteAccount(btn.dataset.id);
        if (!removed) return;
        App.UI.showToast(`"${removed.item.name}" silindi.`, {
          actionLabel: 'Geri Al',
          duration: 5000,
          onAction: () => {
            App.Store.restoreAccount(
              removed.item,
              removed.index,
              removed.affectedExpenseIds,
              removed.removedCardInstallments
            );
            App.UI.showToast('Hesap geri yüklendi.');
          },
        });
      });
    });

    container.querySelectorAll('[data-action="delete-cc-inst"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteCardInstallment && App.Store.deleteCardInstallment(btn.dataset.id);
        if (!removed) return;
        App.UI.showToast(`"${removed.plan.title}" taksit planı iptal edildi.`, {
          actionLabel: 'Geri Al',
          duration: 5000,
          onAction: () => {
            App.Store.restoreCardInstallment(removed);
            App.UI.showToast('Taksit planı geri yüklendi.');
          },
        });
      });
    });

    const addRecBtn = container.querySelector('#add-receivable-btn');
    if (addRecBtn) {
      addRecBtn.addEventListener('click', () => openReceivableModal(null));
    }

    container.querySelectorAll('[data-action="edit-rec"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = (state.receivables || []).find((r) => r.id === btn.dataset.id);
        if (rec) openReceivableModal(rec);
      });
    });

    container.querySelectorAll('[data-action="delete-rec"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteReceivable(btn.dataset.id);
        if (!removed) return;
        App.UI.showToast(`"${removed.item.title}" alacağı silindi.`, {
          actionLabel: 'Geri Al',
          duration: 5000,
          onAction: () => {
            App.Store.restoreReceivable(removed.item, removed.index);
            App.UI.showToast('Alacak geri yüklendi.');
          },
        });
      });
    });

    container.querySelectorAll('[data-action="collect-rec"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = (state.receivables || []).find((r) => r.id === btn.dataset.id);
        if (!rec) return;
        openCollectReceivableModal(rec);
      });
    });
  }

  function openAccountModal(existing, defaultType) {
    const state = App.Store.getState();
    const { escapeHtml, formatInputNumber, toTry } = App.Utils;
    const isEdit = Boolean(existing);
    const curType = existing ? existing.type : defaultType || 'bank';
    const curAssetType = existing && existing.assetType ? existing.assetType : 'TRY';
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;

    const dayOpts = (selected) =>
      Array.from({ length: 31 }, (_, i) => i + 1)
        .map((d) => `<option value="${d}" ${d === selected ? 'selected' : ''}>Ayın ${d}. günü</option>`)
        .join('');

    const html = `
      <form id="account-modal-form" class="form-grid">
        <div class="form-grid cols-2">
          <div class="field">
            <label for="acc-type">Hesap / Kart Türü</label>
            <select id="acc-type" class="select">
              <option value="bank" ${curType === 'bank' ? 'selected' : ''}>🏦 Vadesiz Banka</option>
              <option value="cash" ${curType === 'cash' ? 'selected' : ''}>💵 Nakit Cüzdan</option>
              <option value="investment" ${curType === 'investment' ? 'selected' : ''}>📈 Yatırım / Birikim</option>
              <option value="credit_card" ${curType === 'credit_card' ? 'selected' : ''}>💳 Kredi Kartı</option>
            </select>
          </div>
          <div class="field">
            <label for="acc-name">Hesap / Kart Adı</label>
            <input id="acc-name" class="input" type="text" required placeholder="Örn: Maaş Bankası, Cüzdan, Axess" value="${existing ? escapeHtml(existing.name) : ''}" />
          </div>
        </div>

        <!-- Banka / Nakit bakiye -->
        <div id="acc-std-fields" class="field" style="${curType === 'bank' || curType === 'cash' ? '' : 'display:none;'}">
          <label for="acc-balance">Güncel Bakiye (${currencyMeta.label})</label>
          <input id="acc-balance" class="input" type="number" step="any" placeholder="Örn: 25000" value="${existing && (existing.type === 'bank' || existing.type === 'cash') ? formatInputNumber(existing.balanceTry, state) : ''}" />
        </div>

        <!-- Yatırım / Birikim alanları -->
        <div id="acc-inv-fields" class="form-grid" style="${curType === 'investment' ? '' : 'display:none;'}">
          <div class="form-grid cols-2">
            <div class="field">
              <label for="acc-asset-type">Varlık Türü</label>
              <select id="acc-asset-type" class="select">
                <option value="TRY" ${curAssetType === 'TRY' ? 'selected' : ''}>TL (₺)</option>
                <option value="USD" ${curAssetType === 'USD' ? 'selected' : ''}>Amerikan Doları ($)</option>
                <option value="EUR" ${curAssetType === 'EUR' ? 'selected' : ''}>Euro (€)</option>
                <option value="GOLD" ${curAssetType === 'GOLD' ? 'selected' : ''}>Gram Altın (gr)</option>
              </select>
            </div>
            <div class="field">
              <label for="acc-asset-amount" id="acc-asset-lbl">${curAssetType === 'TRY' ? `Tutar (${currencyMeta.label})` : curAssetType === 'GOLD' ? 'Miktar (Gram)' : `Miktar (${curAssetType})`}</label>
              <input id="acc-asset-amount" class="input" type="number" min="0" step="any" placeholder="Örn: 12.5" value="${
                existing && existing.type === 'investment'
                  ? curAssetType === 'TRY'
                    ? formatInputNumber(existing.balanceTry, state)
                    : existing.assetAmount || ''
                  : ''
              }" />
            </div>
          </div>
          <div id="acc-cost-basis-wrap" class="field" style="${curAssetType !== 'TRY' ? '' : 'display:none;'}">
            <label for="acc-cost-basis">Alış Maliyeti (${currencyMeta.label} — İsteğe bağlı)</label>
            <input id="acc-cost-basis" class="input" type="number" min="0" step="any" placeholder="Örn: 18500 (boş bırakılabilir)" value="${
              existing && existing.type === 'investment' && existing.costBasisTry > 0
                ? formatInputNumber(existing.costBasisTry, state)
                : ''
            }" />
            <span class="hint-text" style="font-size:0.74rem;">Girersen canlı kurdan anlık kâr/zarar yüzdesi kartında gösterilir.</span>
          </div>
        </div>

        <!-- Kredi Kartı alanları -->
        <div id="acc-cc-fields" class="form-grid" style="${curType === 'credit_card' ? '' : 'display:none;'}">
          <div class="form-grid cols-2">
            <div class="field">
              <label for="acc-cc-limit">Toplam Limit (${currencyMeta.label})</label>
              <input id="acc-cc-limit" class="input" type="number" min="0" step="any" placeholder="Örn: 60000" value="${existing && existing.type === 'credit_card' ? formatInputNumber(existing.limitTry, state) : ''}" />
            </div>
            <div class="field">
              <label for="acc-cc-debt">Toplam Kart Borcu (${currencyMeta.label})</label>
              <input id="acc-cc-debt" class="input" type="number" min="0" step="any" placeholder="Örn: 8500" value="${existing && existing.type === 'credit_card' ? formatInputNumber(existing.debtTry, state) : ''}" />
            </div>
          </div>
          <div class="field">
            <label for="acc-cc-billed">Kesilmiş Ekstre Borcu (${currencyMeta.label} — İsteğe bağlı)</label>
            <input id="acc-cc-billed" class="input" type="number" min="0" step="any" placeholder="Boş bırakılırsa tüm borç tek kalem sayılır" value="${existing && existing.type === 'credit_card' && existing.billedDebtTry > 0 ? formatInputNumber(existing.billedDebtTry, state) : ''}" />
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="acc-cc-stmt">Hesap Kesim Günü</label>
              <select id="acc-cc-stmt" class="select">${dayOpts(existing ? existing.statementDay || 1 : 1)}</select>
            </div>
            <div class="field">
              <label for="acc-cc-due">Son Ödeme Günü</label>
              <select id="acc-cc-due" class="select">${dayOpts(existing ? existing.dueDay || 11 : 11)}</select>
            </div>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" id="acc-cancel-btn" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Güncelle' : 'Kaydet'}</button>
        </div>
      </form>
    `;

    App.UI.openModal(isEdit ? 'Hesap / Kart Düzenle' : 'Yeni Hesap / Kart Ekle', html, (root, close) => {
      const typeSel = root.querySelector('#acc-type');
      const stdBox = root.querySelector('#acc-std-fields');
      const invBox = root.querySelector('#acc-inv-fields');
      const ccBox = root.querySelector('#acc-cc-fields');
      const assetSel = root.querySelector('#acc-asset-type');
      const assetLbl = root.querySelector('#acc-asset-lbl');

      function syncVisibility() {
        const t = typeSel.value;
        stdBox.style.display = t === 'bank' || t === 'cash' ? '' : 'none';
        invBox.style.display = t === 'investment' ? '' : 'none';
        ccBox.style.display = t === 'credit_card' ? '' : 'none';
      }

      const costWrap = root.querySelector('#acc-cost-basis-wrap');

      function syncAssetLabel() {
        const at = assetSel.value;
        assetLbl.textContent =
          at === 'TRY' ? `Tutar (${currencyMeta.label})` : at === 'GOLD' ? 'Miktar (Gram)' : `Miktar (${at})`;
        if (costWrap) costWrap.style.display = at !== 'TRY' ? '' : 'none';
      }

      typeSel.addEventListener('change', syncVisibility);
      assetSel.addEventListener('change', syncAssetLabel);
      root.querySelector('#acc-cancel-btn').addEventListener('click', close);

      root.querySelector('#account-modal-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const type = typeSel.value;
        const name = root.querySelector('#acc-name').value.trim();
        if (!name) return;

        const payload = { type, name };
        if (type === 'bank' || type === 'cash') {
          const rawBal = parseFloat(root.querySelector('#acc-balance').value);
          payload.balanceTry = toTry(isNaN(rawBal) ? 0 : rawBal, state.currency, state.rates);
        } else if (type === 'investment') {
          const at = assetSel.value;
          const rawVal = parseFloat(root.querySelector('#acc-asset-amount').value);
          const safeVal = isNaN(rawVal) || rawVal < 0 ? 0 : rawVal;
          payload.assetType = at;
          if (at === 'TRY') {
            payload.balanceTry = toTry(safeVal, state.currency, state.rates);
            payload.assetAmount = 0;
            payload.costBasisTry = 0;
          } else {
            payload.assetAmount = safeVal;
            const rawCost = parseFloat(root.querySelector('#acc-cost-basis') ? root.querySelector('#acc-cost-basis').value : '');
            payload.costBasisTry = Number.isFinite(rawCost) && rawCost > 0 ? toTry(rawCost, state.currency, state.rates) : 0;
          }
        } else if (type === 'credit_card') {
          const rawLimit = parseFloat(root.querySelector('#acc-cc-limit').value);
          const rawDebt = parseFloat(root.querySelector('#acc-cc-debt').value);
          const rawBilled = parseFloat(root.querySelector('#acc-cc-billed') ? root.querySelector('#acc-cc-billed').value : '');
          payload.limitTry = toTry(isNaN(rawLimit) || rawLimit < 0 ? 0 : rawLimit, state.currency, state.rates);
          payload.debtTry = toTry(isNaN(rawDebt) || rawDebt < 0 ? 0 : rawDebt, state.currency, state.rates);
          payload.billedDebtTry = Number.isFinite(rawBilled) && rawBilled > 0 ? toTry(rawBilled, state.currency, state.rates) : 0;
          payload.statementDay = parseInt(root.querySelector('#acc-cc-stmt').value, 10) || 1;
          payload.dueDay = parseInt(root.querySelector('#acc-cc-due').value, 10) || 11;
        }

        if (isEdit) {
          App.Store.updateAccount(existing.id, payload);
          App.UI.showToast('Hesap / kart güncellendi.');
        } else {
          App.Store.addAccount(payload);
          App.UI.showToast('Yeni hesap / kart eklendi.');
        }
        close();
      });
    });
  }

  function openTransferModal(presetToId) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, formatInputNumber, toTry } = App.Utils;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const accounts = state.accounts || [];
    const sources = accounts.filter((a) => a.type !== 'credit_card');
    if (sources.length === 0 || accounts.length < 2) {
      App.UI.showToast('Transfer için en az 1 kaynak hesap ve 1 hedef hesap/kart gerekir.');
      return;
    }

    const defaultFromId = sources[0].id;
    const defaultTo =
      (presetToId && accounts.find((a) => a.id === presetToId && a.id !== defaultFromId)) ||
      accounts.find((a) => a.id !== defaultFromId);
    const defaultToId = defaultTo ? defaultTo.id : '';

    const renderOpts = (list, selectedId) =>
      list
        .map((a) => {
          const meta = ACCOUNT_TYPES[a.type] || ACCOUNT_TYPES.bank;
          const extra =
            a.type === 'credit_card'
              ? ` (Borç: ${formatMoney(a.debtTry, state)})`
              : ` (${formatMoney(App.Store.getAccountLiveValueTry(a, state.rates), state)})`;
          return `<option value="${a.id}" ${a.id === selectedId ? 'selected' : ''}>${meta.icon} ${escapeHtml(a.name)}${escapeHtml(extra)}</option>`;
        })
        .join('');

    const presetAmt =
      defaultTo && defaultTo.type === 'credit_card' && defaultTo.debtTry > 0
        ? formatInputNumber(
            defaultTo.billedDebtTry > 0 ? Math.min(defaultTo.debtTry, defaultTo.billedDebtTry) : defaultTo.debtTry,
            state
          )
        : '';

    const html = `
      <form id="transfer-modal-form" class="form-grid">
        <div class="field">
          <label for="tr-from">Kaynak Hesap (Çıkış)</label>
          <select id="tr-from" class="select">${renderOpts(sources, defaultFromId)}</select>
        </div>

        <div class="field">
          <label for="tr-to">Hedef Hesap / Kredi Kartı (Giriş)</label>
          <select id="tr-to" class="select">${renderOpts(accounts, defaultToId)}</select>
        </div>

        <div class="field">
          <label for="tr-amount">Transfer Tutarı (${currencyMeta.label})</label>
          <input id="tr-amount" class="input" type="number" min="0.01" step="any" required placeholder="Örn: 5000" value="${presetAmt}" />
          <div id="tr-card-hint" class="hint-text" style="font-size:0.78rem;"></div>
        </div>

        <div class="modal-actions">
          <button type="button" id="tr-cancel-btn" class="btn btn-secondary">İptal</button>
          <button type="submit" id="tr-submit-btn" class="btn btn-primary">Transferi Uygula</button>
        </div>
      </form>
    `;

    App.UI.openModal('Hesaplar Arası Transfer / Ekstre Öde', html, (root, close) => {
      const fromSel = root.querySelector('#tr-from');
      const toSel = root.querySelector('#tr-to');
      const amtInp = root.querySelector('#tr-amount');
      const hintBox = root.querySelector('#tr-card-hint');
      const submitBtn = root.querySelector('#tr-submit-btn');

      function syncHint() {
        const toAcc = accounts.find((a) => a.id === toSel.value);
        if (toAcc && toAcc.type === 'credit_card') {
          submitBtn.textContent = 'Kredi Kartı Ekstresini Öde';
          const billed = Math.min(Number(toAcc.debtTry) || 0, Math.max(0, Number(toAcc.billedDebtTry) || 0));
          hintBox.innerHTML =
            toAcc.debtTry > 0
              ? billed > 0
                ? `Kesilmiş ekstre: <strong>${formatMoney(billed, state)}</strong> · Toplam borç: <strong>${formatMoney(toAcc.debtTry, state)}</strong><br /><button type="button" id="tr-fill-billed" class="tag-reset-btn">Kesilmiş ekstreyi doldur</button> · <button type="button" id="tr-fill-debt" class="tag-reset-btn">Tüm borcu doldur</button>`
                : `Kart borcu: <strong>${formatMoney(toAcc.debtTry, state)}</strong> · <button type="button" id="tr-fill-debt" class="tag-reset-btn">Tüm borcu doldur</button>`
              : 'Bu kartın şu an güncel borcu görünmüyor.';
          const fillBilledBtn = hintBox.querySelector('#tr-fill-billed');
          if (fillBilledBtn) {
            fillBilledBtn.addEventListener('click', () => {
              amtInp.value = formatInputNumber(billed, state);
            });
          }
          const fillBtn = hintBox.querySelector('#tr-fill-debt');
          if (fillBtn) {
            fillBtn.addEventListener('click', () => {
              amtInp.value = formatInputNumber(toAcc.debtTry, state);
            });
          }
        } else {
          submitBtn.textContent = 'Transferi Uygula';
          hintBox.textContent = 'Kaynak hesaptan düşülüp hedef hesaba aktarılır (Yatırım hesaplarında güncel kur kullanılır).';
        }
      }

      toSel.addEventListener('change', syncHint);
      syncHint();
      root.querySelector('#tr-cancel-btn').addEventListener('click', close);

      root.querySelector('#transfer-modal-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const fromId = fromSel.value;
        const toId = toSel.value;
        if (fromId === toId) {
          App.UI.showToast('Kaynak ve hedef hesap aynı olamaz.');
          return;
        }
        const rawAmt = parseFloat(amtInp.value);
        if (!(rawAmt > 0)) return;
        const amtTry = toTry(rawAmt, state.currency, state.rates);
        const res = App.Store.transferBetweenAccounts(fromId, toId, amtTry);
        if (!res.ok) {
          App.UI.showToast(res.error || 'Transfer gerçekleştirilemedi.');
          return;
        }
        close();
        const msg = res.isCardPayment
          ? `${res.fromName} → ${res.toName} ekstre ödemesi (${formatMoney(amtTry, state)}) yapıldı.`
          : `${res.fromName} → ${res.toName} (${formatMoney(amtTry, state)}) aktarıldı.`;
        App.UI.showToast(msg, {
          actionLabel: 'Geri Al',
          duration: 5000,
          onAction: () => {
            App.Store.undoTransfer(res.undo);
            App.UI.showToast('Transfer geri alındı.');
          },
        });
      });
    });
  }

  function openReceivableModal(existing) {
    const state = App.Store.getState();
    const { escapeHtml, formatInputNumber, toTry } = App.Utils;
    const isEdit = Boolean(existing);
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;

    const html = `
      <form id="receivable-modal-form" class="form-grid">
        <div class="field">
          <label for="rec-title">Kişi / Açıklama</label>
          <input id="rec-title" class="input" type="text" required placeholder="Örn: Ahmet (Yemek paylaşımı), Freelance bakiye" value="${existing ? escapeHtml(existing.title) : ''}" />
        </div>
        <div class="form-grid cols-2">
          <div class="field">
            <label for="rec-amount">Tutar (${currencyMeta.label})</label>
            <input id="rec-amount" class="input" type="number" min="0.01" step="any" required placeholder="Örn: 1500" value="${existing ? formatInputNumber(existing.amountTry, state) : ''}" />
          </div>
          <div class="field">
            <label for="rec-date">Beklenen Tarih (İsteğe bağlı)</label>
            <input id="rec-date" class="input" type="date" value="${existing ? escapeHtml(existing.expectedDate || '') : ''}" />
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" id="rec-cancel-btn" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Güncelle' : 'Alacağı Kaydet'}</button>
        </div>
      </form>
    `;

    App.UI.openModal(isEdit ? 'Alacağı Düzenle' : 'Yeni Alacak Ekle', html, (root, close) => {
      root.querySelector('#rec-cancel-btn').addEventListener('click', close);
      root.querySelector('#receivable-modal-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const title = root.querySelector('#rec-title').value.trim();
        const rawAmt = parseFloat(root.querySelector('#rec-amount').value);
        const expectedDate = root.querySelector('#rec-date').value || '';
        if (!title || !(rawAmt > 0)) return;
        const amountTry = toTry(rawAmt, state.currency, state.rates);

        if (isEdit) {
          App.Store.updateReceivable(existing.id, { title, amountTry, expectedDate });
          App.UI.showToast('Alacak güncellendi.');
        } else {
          App.Store.addReceivable({ title, amountTry, expectedDate });
          App.UI.showToast('Alacak eklendi.');
        }
        close();
      });
    });
  }

  function openCollectReceivableModal(rec) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const depositAccounts = (state.accounts || []).filter((a) => a.type === 'bank' || a.type === 'cash');

    // Hiç Banka/Nakit hesabı yoksa tek tıkla kapat + Undo sun
    if (depositAccounts.length === 0) {
      const undo = App.Store.collectReceivable(rec.id, '');
      if (!undo) return;
      App.UI.showToast(`"${rec.title}" (${formatMoney(rec.amountTry, state)}) tahsil edildi.`, {
        actionLabel: 'Geri Al',
        duration: 5000,
        onAction: () => {
          App.Store.uncollectReceivable(undo);
          App.UI.showToast('Tahsilat geri alındı.');
        },
      });
      return;
    }

    const optsHtml =
      depositAccounts
        .map((a) => {
          const meta = ACCOUNT_TYPES[a.type] || ACCOUNT_TYPES.bank;
          return `<option value="${a.id}">${meta.icon} ${escapeHtml(a.name)} (${escapeHtml(formatMoney(a.balanceTry, state))})</option>`;
        })
        .join('') + '<option value="">Hesaba ekleme (Sadece alacağı kapat)</option>';

    const html = `
      <form id="collect-rec-form" class="form-grid">
        <p class="hint-text" style="margin:0;">
          <strong>${escapeHtml(rec.title)}</strong> için <strong>${formatMoney(rec.amountTry, state)}</strong> tahsil ediliyor. Tutarı hangi hesaba eklemek istersin?
        </p>
        <div class="field">
          <label for="collect-rec-acc">Hedef Hesap (İsteğe bağlı)</label>
          <select id="collect-rec-acc" class="select">${optsHtml}</select>
        </div>
        <div class="modal-actions">
          <button type="button" id="collect-rec-cancel" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">✓ Tahsil Edildi Olarak İşaretle</button>
        </div>
      </form>
    `;

    App.UI.openModal('Alacağı Tahsil Et', html, (root, close) => {
      root.querySelector('#collect-rec-cancel').addEventListener('click', close);
      root.querySelector('#collect-rec-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const targetId = root.querySelector('#collect-rec-acc').value || '';
        const undo = App.Store.collectReceivable(rec.id, targetId);
        close();
        if (!undo) return;
        const accObj = targetId ? App.Store.getAccountById(targetId) : null;
        const msg = accObj
          ? `"${rec.title}" tahsil edildi ve ${accObj.name} hesabına eklendi.`
          : `"${rec.title}" tahsil edildi olarak kapatıldı.`;
        App.UI.showToast(msg, {
          actionLabel: 'Geri Al',
          duration: 5000,
          onAction: () => {
            App.Store.uncollectReceivable(undo);
            App.UI.showToast('Tahsilat geri alındı.');
          },
        });
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.AssetsAndCards = {
    ACCOUNT_TYPES,
    renderAssetsAndCardsView,
    openAccountModal,
    openTransferModal,
    openReceivableModal,
  };
})(window);
