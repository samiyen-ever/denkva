/* ==========================================================================
   MaaşAkışı - v2-B: "Maaşım Ne Kadar Dayanır?" Projeksiyon Modülü (Fintech SVG)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getLocale = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');

  function formatCompactAxisTry(tryVal, state) {
    if (App.Utils.isPrivacyMode && App.Utils.isPrivacyMode()) return '•••';
    const val = App.Utils.fromTry(tryVal, state.currency, state.rates);
    const sym = (App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY).symbol;
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    const decSep = getLocale() === 'en-US' ? '.' : ',';
    if (abs >= 1000000) return `${sign}${(abs / 1000000).toFixed(1).replace('.', decSep)}${tt('optProj.unitM')} ${sym}`;
    if (abs >= 1000) {
      const k = abs / 1000;
      const kStr = k >= 10 ? String(Math.round(k)) : k.toFixed(1).replace('.0', '').replace('.', decSep);
      return `${sign}${kStr}${tt('optProj.unitK')} ${sym}`;
    }
    return `${sign}${Math.round(abs)} ${sym}`;
  }

  function formatShortDateOffset(daysOffset) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    return new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'short' }).format(d);
  }

  // Hem bu modül hem de "A vs. B" karşılaştırması için ortak projeksiyon hesabı (fiili alınan gelir bazlı)
  // Kira, fatura, birikim, abonelik ve taksit gibi dönemlik sabit kalemler günlük yakım hızını yapay şişirmez.
  const FIXED_BURN_CATEGORIES = new Set(['cat_kira', 'cat_fatura', 'cat_birikim']);

  function computeProjection(state, extraSpendTry) {
    const extra = Math.max(0, Number(extraSpendTry) || 0);
    const totalIncomeTry = App.Store.getReceivedIncomeTry();
    const totalExpensesTry = App.Store.getTotalExpensesTry() + extra;
    const payBreak = App.Store.getPaymentBreakdown();
    const remainingTry = payBreak.freeCashAfterUpcomingTry - extra;
    const cycle = App.Utils.getPaydayCountdown(state.payday);

    const totalDays = Math.max(1, cycle.totalCycleDays || 30);
    const daysPassed = Math.max(1, cycle.daysPassed || 1);
    const daysLeft = Math.max(0, cycle.daysLeft || 0);

    // Günlük harcama temposu: yalnızca ödenmiş değişken giderlerden hesaplanır (ilk gün kira/fatura şişmesini önler)
    const variablePaidTry = (state.expenses || []).reduce((sum, e) => {
      if (!e || e.status === 'upcoming') return sum;
      if (FIXED_BURN_CATEGORIES.has(e.categoryId)) return sum;
      return sum + (Number(e.amountTry) || 0);
    }, 0);
    const dailyBurnTry = (variablePaidTry + extra) / daysPassed;
    const projectedEndBalanceTry = remainingTry - dailyBurnTry * daysLeft;

    let daysCanLast = daysLeft;
    let willRunOutEarly = false;
    let runOutDayOffset = null;

    if (totalIncomeTry <= 0) {
      return {
        hasIncome: false,
        status: 'empty',
        totalIncomeTry,
        totalExpensesTry,
        remainingTry,
        dailyBurnTry: 0,
        projectedEndBalanceTry: 0,
        daysCanLast: 0,
        daysLeft,
        daysPassed,
        totalDays,
        willRunOutEarly: false,
        runOutDateLabel: '',
        cycle,
      };
    }

    if (remainingTry <= 0) {
      daysCanLast = 0;
      willRunOutEarly = true;
      runOutDayOffset = 0;
    } else if (dailyBurnTry > 0) {
      const sustainableDays = Math.floor(remainingTry / dailyBurnTry);
      if (sustainableDays < daysLeft) {
        daysCanLast = sustainableDays;
        willRunOutEarly = true;
        runOutDayOffset = sustainableDays;
      } else {
        daysCanLast = daysLeft;
        willRunOutEarly = false;
      }
    }

    let runOutDateLabel = '';
    if (willRunOutEarly && runOutDayOffset !== null) {
      const d = new Date();
      d.setDate(d.getDate() + runOutDayOffset);
      runOutDateLabel = new Intl.DateTimeFormat(getLocale(), {
        day: 'numeric',
        month: 'long',
      }).format(d);
    }

    let status = 'good';
    if (remainingTry <= 0 || (willRunOutEarly && daysCanLast <= Math.max(3, Math.floor(daysLeft * 0.4)))) {
      status = 'danger';
    } else if (willRunOutEarly || projectedEndBalanceTry < totalIncomeTry * 0.1) {
      status = 'warning';
    }

    return {
      hasIncome: true,
      status,
      totalIncomeTry,
      totalExpensesTry,
      remainingTry,
      dailyBurnTry,
      projectedEndBalanceTry,
      daysCanLast,
      daysLeft,
      daysPassed,
      totalDays,
      willRunOutEarly,
      runOutDateLabel,
      cycle,
    };
  }

  function buildProjectionChart(proj, state) {
    const { escapeHtml, formatMoney } = App.Utils;
    const isPriv = App.Utils.isPrivacyMode && App.Utils.isPrivacyMode();
    const sym = (App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY).symbol;

    const w = 600;
    const h = 222;
    const padL = 62;
    const padR = 24;
    const padT = 38;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const rawMax = Math.max(proj.totalIncomeTry, proj.remainingTry, proj.projectedEndBalanceTry, 1);
    const rawMin = Math.min(0, proj.projectedEndBalanceTry, proj.remainingTry);
    const hasNeg = rawMin < 0;

    // Aşırı negatif projeksiyonlarda pozitif bölgenin ezilmesini önleyen dengeli ölçekleme
    const maxY = rawMax * 1.12;
    const minY = hasNeg ? rawMin * 1.12 : 0;

    let zeroY;
    if (!hasNeg) {
      zeroY = padT + plotH;
    } else {
      const naturalZeroFrac = maxY / (maxY - minY);
      const balancedZeroFrac = Math.min(0.76, Math.max(0.38, naturalZeroFrac));
      zeroY = padT + balancedZeroFrac * plotH;
    }

    function xAt(day) {
      return padL + (Math.min(proj.totalDays, Math.max(0, day)) / proj.totalDays) * plotW;
    }
    function yAt(val) {
      if (!hasNeg) {
        return padT + ((maxY - Math.max(0, val)) / Math.max(1, maxY)) * plotH;
      }
      if (val >= 0) {
        return zeroY - (val / Math.max(1, maxY)) * (zeroY - padT);
      }
      return zeroY + (Math.abs(val) / Math.max(1, Math.abs(minY))) * (padT + plotH - zeroY);
    }

    const startX = xAt(0);
    const startY = yAt(proj.totalIncomeTry);
    const todayX = xAt(proj.daysPassed);
    const todayY = yAt(proj.remainingTry);
    const endX = xAt(proj.totalDays);
    const endY = yAt(proj.projectedEndBalanceTry);

    const projColor =
      proj.status === 'danger' ? '#ef4444' : proj.status === 'warning' ? '#f59e0b' : '#10b981';

    // 0 çizgisini kesen kesişim noktalarını hesapla (pozitif yeşil alan / negatif kırmızı alan ayrımı)
    function crossingX(x1, yVal1, x2, yVal2) {
      if ((yVal1 >= 0 && yVal2 >= 0) || (yVal1 <= 0 && yVal2 <= 0)) return null;
      const ratio = yVal1 / (yVal1 - yVal2);
      return x1 + ratio * (x2 - x1);
    }

    const cross1 = crossingX(startX, proj.totalIncomeTry, todayX, proj.remainingTry);
    const cross2 = crossingX(todayX, proj.remainingTry, endX, proj.projectedEndBalanceTry);

    const posAreas = [];
    const negAreas = [];

    function pushSegmentArea(x1, v1, y1, x2, v2, y2, cx) {
      if (cx !== null) {
        if (v1 >= 0) {
          posAreas.push(`M ${x1.toFixed(1)} ${zeroY.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} L ${cx.toFixed(1)} ${zeroY.toFixed(1)} Z`);
          negAreas.push(`M ${cx.toFixed(1)} ${zeroY.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x2.toFixed(1)} ${zeroY.toFixed(1)} Z`);
        } else {
          negAreas.push(`M ${x1.toFixed(1)} ${zeroY.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} L ${cx.toFixed(1)} ${zeroY.toFixed(1)} Z`);
          posAreas.push(`M ${cx.toFixed(1)} ${zeroY.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x2.toFixed(1)} ${zeroY.toFixed(1)} Z`);
        }
      } else if (v1 >= 0 && v2 >= 0) {
        posAreas.push(`M ${x1.toFixed(1)} ${zeroY.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x2.toFixed(1)} ${zeroY.toFixed(1)} Z`);
      } else {
        negAreas.push(`M ${x1.toFixed(1)} ${zeroY.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x2.toFixed(1)} ${zeroY.toFixed(1)} Z`);
      }
    }

    pushSegmentArea(startX, proj.totalIncomeTry, startY, todayX, proj.remainingTry, todayY, cross1);
    pushSegmentArea(todayX, proj.remainingTry, todayY, endX, proj.projectedEndBalanceTry, endY, cross2);

    // 3 hafif yatay kılavuz çizgisi & sol Y-ekseni referansları (Maks, 0 ₺, Dönem Sonu / Orta)
    const topGridY = yAt(rawMax);
    const midGridY = hasNeg ? zeroY : yAt(rawMax * 0.5);
    const botGridY = hasNeg ? yAt(rawMin) : zeroY;

    const gridLines = [
      { y: topGridY, label: formatCompactAxisTry(rawMax, state), isZero: false },
      { y: midGridY, label: hasNeg ? '' : formatCompactAxisTry(rawMax * 0.5, state), isZero: hasNeg },
      { y: botGridY, label: hasNeg ? formatCompactAxisTry(rawMin, state) : '', isZero: !hasNeg },
    ];

    const gridSvg = gridLines
      .map(
        (g) => `
          <line x1="${padL}" y1="${g.y.toFixed(1)}" x2="${w - padR}" y2="${g.y.toFixed(1)}"
            stroke="${g.isZero ? 'var(--border-strong)' : 'var(--border-subtle)'}"
            stroke-opacity="${g.isZero ? '0.9' : '0.6'}"
            stroke-dasharray="${g.isZero ? '5 4' : '3 4'}"
            stroke-width="${g.isZero ? '1.3' : '1'}" />
          ${
            g.label
              ? `<text x="${padL - 8}" y="${(g.y + 3.5).toFixed(1)}" text-anchor="end" class="proj-svg-axis">${escapeHtml(g.label)}</text>`
              : ''
          }
        `
      )
      .join('');

    // 0 ₺ zarif rozet (sol eksende tam sıfır çizgisinde)
    const zeroPillText = isPriv ? '0' : `0 ${sym}`;
    const zeroBadgeSvg = `
      <g class="proj-zero-pill">
        <rect x="${padL - 44}" y="${(zeroY - 9).toFixed(1)}" width="38" height="18" rx="9" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1" />
        <text x="${padL - 25}" y="${(zeroY + 3.5).toFixed(1)}" text-anchor="middle" class="proj-svg-zero">${escapeHtml(zeroPillText)}</text>
      </g>
    `;

    // "Bugün · X ₺" yüzen rozet (noktanın üstünde — Dönem Başı ile asla çakışmaz)
    const todayBadgeText = tt('optProj.todayBadge', { amount: formatMoney(proj.remainingTry, state) });
    const badgeW = Math.min(188, Math.max(96, todayBadgeText.length * 6.8 + 18));
    const badgeX = Math.min(w - padR - badgeW / 2, Math.max(padL + badgeW / 2, todayX));
    const badgeY = Math.max(15, todayY - 22);

    // Tahmini Bitiş noktası + akıllı çakışma kaçınması
    let runOutSvg = '';
    let runOutPoint = null;
    if (proj.willRunOutEarly && proj.remainingTry > 0 && proj.dailyBurnTry > 0 && cross2 !== null) {
      const zx = cross2;
      const alertLabel = tt('optProj.runOutBadge', { date: proj.runOutDateLabel || formatShortDateOffset(proj.daysCanLast) });
      const alertW = Math.min(146, Math.max(88, alertLabel.length * 6.5 + 14));
      const alertX = Math.min(w - padR - alertW / 2, Math.max(padL + alertW / 2, zx));
      // Bugün rozetiyle yatay ve dikey yakınsa sıfır çizgisinin ALTINA koy
      const collidesAbove = Math.abs(alertX - badgeX) < (badgeW + alertW) / 2 + 6 && Math.abs((zeroY - 18) - badgeY) < 28;
      const alertY = collidesAbove ? Math.min(h - padB - 10, zeroY + 19) : Math.max(15, zeroY - 18);

      runOutSvg = `
        <g class="proj-alert-badge">
          <rect x="${(alertX - alertW / 2).toFixed(1)}" y="${(alertY - 10).toFixed(1)}" width="${alertW.toFixed(1)}" height="20" rx="10" fill="var(--danger-bg)" stroke="rgba(239, 68, 68, 0.45)" stroke-width="1" />
          <text x="${alertX.toFixed(1)}" y="${(alertY + 3.5).toFixed(1)}" text-anchor="middle" class="proj-svg-alert">${escapeHtml(alertLabel)}</text>
        </g>
      `;
      runOutPoint = {
        id: 'runout',
        x: zx,
        y: zeroY,
        r: 5,
        fill: '#ef4444',
        title: tt('optProj.ptRunOutTitle'),
        date: proj.runOutDateLabel || formatShortDateOffset(proj.daysCanLast),
        amount: formatMoney(0, state),
        sub: tt('optProj.ptRunOutSub', { days: proj.daysCanLast }),
      };
    }

    const startDateLabel = formatShortDateOffset(-proj.daysPassed);
    const todayDateLabel = formatShortDateOffset(0);

    const points = [
      {
        id: 'start',
        x: startX,
        y: startY,
        r: 4.5,
        fill: 'var(--accent-600)',
        title: tt('optProj.ptStartTitle'),
        date: startDateLabel,
        amount: formatMoney(proj.totalIncomeTry, state),
        sub: tt('optProj.ptStartSub'),
      },
      {
        id: 'today',
        x: todayX,
        y: todayY,
        r: 5.5,
        fill: 'var(--accent-600)',
        title: tt('optProj.ptTodayTitle'),
        date: todayDateLabel,
        amount: formatMoney(proj.remainingTry, state),
        sub: tt('optProj.ptTodaySub', { daily: formatMoney(proj.dailyBurnTry, state) }),
      },
    ];
    if (runOutPoint) points.push(runOutPoint);
    points.push({
      id: 'end',
      x: endX,
      y: endY,
      r: 5,
      fill: projColor,
      title: tt('optProj.ptEndTitle'),
      date: proj.cycle.dateLabel,
      amount: formatMoney(proj.projectedEndBalanceTry, state),
      sub: proj.projectedEndBalanceTry < 0 ? tt('optProj.ptEndSubDeficit') : tt('optProj.ptEndSubSurplus'),
    });

    const uid = 'proj_' + Math.random().toString(36).slice(2, 7);

    const svgHtml = `
      <div class="proj-svg-stage">
        <svg class="proj-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeHtml(tt('optProj.svgAria'))}">
          <defs>
            <linearGradient id="${uid}_pos" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#10b981" stop-opacity="0.26" />
              <stop offset="100%" stop-color="#10b981" stop-opacity="0.02" />
            </linearGradient>
            <linearGradient id="${uid}_neg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ef4444" stop-opacity="0.04" />
              <stop offset="100%" stop-color="#ef4444" stop-opacity="0.28" />
            </linearGradient>
          </defs>

          <!-- Yatay kılavuzlar ve 0 ₺ rozeti -->
          ${gridSvg}
          ${zeroBadgeSvg}

          <!-- Pozitif (yeşil) ve negatif (kırmızı) yumuşak alan dolguları -->
          ${posAreas.map((d) => `<path d="${d}" fill="url(#${uid}_pos)" />`).join('')}
          ${negAreas.map((d) => `<path d="${d}" fill="url(#${uid}_neg)" />`).join('')}

          <!-- Bugün dikey rehber çizgisi -->
          <line x1="${todayX.toFixed(1)}" y1="${padT}" x2="${todayX.toFixed(1)}" y2="${(padT + plotH).toFixed(1)}"
            stroke="var(--accent-600)" stroke-opacity="0.4" stroke-dasharray="3 3" stroke-width="1.2" />

          <!-- Gerçekleşen çizgi (Dönem başı -> Bugün) -->
          <line x1="${startX.toFixed(1)}" y1="${startY.toFixed(1)}" x2="${todayX.toFixed(1)}" y2="${todayY.toFixed(1)}"
            stroke="var(--accent-600)" stroke-width="3" stroke-linecap="round" />

          <!-- Tahmini projeksiyon çizgisi (Bugün -> Maaş günü) -->
          <line x1="${todayX.toFixed(1)}" y1="${todayY.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}"
            stroke="${projColor}" stroke-width="2.8" stroke-dasharray="6 4.5" stroke-linecap="round" />

          <!-- Bugün hafif halo / pulse vurgusu -->
          <circle cx="${todayX.toFixed(1)}" cy="${todayY.toFixed(1)}" r="10.5" fill="var(--accent-600)" opacity="0.16" class="proj-today-halo" />

          <!-- Yüzen Bugün Rozeti -->
          <g class="proj-today-badge">
            <rect x="${(badgeX - badgeW / 2).toFixed(1)}" y="${(badgeY - 10).toFixed(1)}" width="${badgeW.toFixed(1)}" height="20" rx="10" fill="var(--accent-600)" />
            <text x="${badgeX.toFixed(1)}" y="${(badgeY + 3.5).toFixed(1)}" text-anchor="middle" class="proj-svg-today-pill">${escapeHtml(todayBadgeText)}</text>
          </g>

          ${runOutSvg}

          <!-- Etkileşimli Noktalar + Geniş Dokunma/Hover Alanları -->
          ${points
            .map(
              (pt, idx) => `
                <g class="chart-hit-node" data-proj-pt="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(pt.title + ': ' + pt.amount)}">
                  <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${pt.r}" fill="${pt.fill}" stroke="var(--bg-surface)" stroke-width="2.2" />
                  <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="15" fill="transparent" />
                </g>
              `
            )
            .join('')}

          <!-- Alt Eksen (Yalnızca Başlangıç ve Bitiş — sıfır çakışma) -->
          <text x="${startX.toFixed(1)}" y="${h - 10}" text-anchor="start" class="proj-svg-axis">${escapeHtml(tt('optProj.axisStart', { date: startDateLabel }))}</text>
          <text x="${endX.toFixed(1)}" y="${h - 10}" text-anchor="end" class="proj-svg-axis">${escapeHtml(tt('optProj.axisPayday', { date: proj.cycle.dateLabel }))}</text>
        </svg>
        <div class="chart-tooltip hidden" role="status" aria-live="polite"></div>
      </div>
    `;

    return { svgHtml, points, w, h };
  }

  function bindProjectionTooltip(chartBox, points, viewW, viewH) {
    if (!chartBox) return;
    const tip = chartBox.querySelector('.chart-tooltip');
    const stage = chartBox.querySelector('.proj-svg-stage');
    if (!tip || !stage) return;
    const { escapeHtml } = App.Utils;

    function showTip(idx) {
      const pt = points[idx];
      if (!pt) return;
      tip.innerHTML = `
        <div class="chart-tip-title">${escapeHtml(pt.title)} · <span>${escapeHtml(pt.date)}</span></div>
        <strong class="chart-tip-val">${escapeHtml(pt.amount)}</strong>
        ${pt.sub ? `<div class="chart-tip-sub">${escapeHtml(pt.sub)}</div>` : ''}
      `;
      tip.classList.remove('hidden');
      const leftPct = Math.min(82, Math.max(18, (pt.x / viewW) * 100));
      const topPct = Math.min(78, Math.max(12, (pt.y / viewH) * 100));
      tip.style.left = leftPct + '%';
      tip.style.top = topPct + '%';
    }

    function hideTip() {
      tip.classList.add('hidden');
    }

    stage.querySelectorAll('[data-proj-pt]').forEach((node) => {
      const idx = Number(node.dataset.projPt);
      node.addEventListener('mouseenter', () => showTip(idx));
      node.addEventListener('focus', () => showTip(idx));
      node.addEventListener('click', (e) => {
        e.stopPropagation();
        showTip(idx);
      });
      node.addEventListener('mouseleave', hideTip);
      node.addEventListener('blur', hideTip);
    });

    stage.addEventListener('mouseleave', hideTip);
  }

  function renderProjectionModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;
    const proj = computeProjection(state, 0);

    if (!proj.hasIncome) {
      container.innerHTML = `
        <div class="card-header">
          <div>
            <h3 class="card-title">${renderIcon('activity', 18)} ${escapeHtml(tt('optProj.titleFull'))}</h3>
            <p class="card-subtitle">${escapeHtml(tt('optProj.subEmpty'))}</p>
          </div>
        </div>
        <div class="empty-state">
          <strong>${escapeHtml(tt('optProj.emptyTitle'))}</strong>
          <p>${escapeHtml(tt('optProj.emptyDesc'))}</p>
        </div>
      `;
      return;
    }

    const badgeText =
      proj.status === 'danger'
        ? tt('optProj.badgeDanger')
        : proj.status === 'warning'
        ? tt('optProj.badgeWarn')
        : tt('optProj.badgeGood');

    const summarySentence =
      proj.remainingTry <= 0
        ? tt('optProj.sumNegHtml', {
            deficit: formatMoney(Math.abs(proj.remainingTry), state),
            date: escapeHtml(proj.cycle.dateLabel),
            days: proj.daysLeft,
          })
        : proj.willRunOutEarly
        ? tt('optProj.sumEarlyHtml', {
            daily: formatMoney(proj.dailyBurnTry, state),
            canLast: proj.daysCanLast,
            runOut: escapeHtml(proj.runOutDateLabel),
            daysLeft: proj.daysLeft,
          })
        : tt('optProj.sumGoodHtml', {
            date: escapeHtml(proj.cycle.dateLabel),
            surplus: formatMoney(Math.max(0, proj.projectedEndBalanceTry), state),
          });

    const built = buildProjectionChart(proj, state);

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">
            ${renderIcon('activity', 18)}
            <span>${escapeHtml(tt('optProj.titleShort'))}</span>
            <span class="health-pill ${proj.status}">${escapeHtml(badgeText)}</span>
          </h3>
          <p class="card-subtitle">${escapeHtml(tt('optProj.subActive'))}</p>
        </div>
      </div>

      <div class="proj-chart-box">
        ${built.svgHtml}
      </div>

      <div class="proj-stats-row">
        <div class="proj-stat">
          <span class="item-meta">${escapeHtml(tt('optProj.statBurnLabel'))}</span>
          <strong>${escapeHtml(tt('optProj.statBurnVal', { daily: formatMoney(proj.dailyBurnTry, state) }))}</strong>
        </div>
        <div class="proj-stat">
          <span class="item-meta">${escapeHtml(proj.willRunOutEarly ? tt('optProj.statCanLastLabel') : tt('optProj.statDaysLeftLabel'))}</span>
          <strong style="color:${proj.willRunOutEarly ? 'var(--danger)' : 'var(--success)'};">
            ${escapeHtml(proj.willRunOutEarly ? tt('optProj.statDaysShort', { days: proj.daysCanLast }) : tt('optProj.statDaysEnough', { days: proj.daysLeft }))}
          </strong>
        </div>
        <div class="proj-stat">
          <span class="item-meta">${escapeHtml(tt('optProj.statEndLabel'))}</span>
          <strong style="color:${proj.projectedEndBalanceTry < 0 ? 'var(--danger)' : 'var(--success)'};">
            ${formatMoney(proj.projectedEndBalanceTry, state)}
          </strong>
        </div>
      </div>

      <div class="plan-callout" style="margin-top:12px;">${summarySentence}</div>
    `;

    bindProjectionTooltip(container.querySelector('.proj-chart-box'), built.points, built.w, built.h);
  }

  App.Features = App.Features || {};
  App.Features.ProjectionModule = { renderProjectionModule, computeProjection };
})(window);
