/* ==========================================================================
   MaaşAkışı - Faz 8: 12 Aylık Yaşam Zaman Çizelgesi & Hayat Olayları
   Hafif SVG/CSS çubuk-çizgi görünümü; taksit ve borç bitişlerini otomatik düşer.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  let selectedMonthIdx = 0;

  function formatCompactMoney(tryVal, state) {
    if (App.Utils.isPrivacyMode && App.Utils.isPrivacyMode()) return '•••';
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const val = App.Utils.fromTry(tryVal, state.currency, state.rates);
    const sym = (App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY).symbol;
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1000000) return `${sign}${(abs / 1000000).toFixed(1)}${tt('life.unitM')} ${sym}`;
    if (abs >= 1000) return `${sign}${Math.round(abs / 1000)}${tt('life.unitK')} ${sym}`;
    return `${sign}${Math.round(abs)} ${sym}`;
  }

  function buildNext12MonthOptions() {
    const intlLoc = App.I18n ? App.I18n.getIntlLocale() : 'tr-TR';
    const shortFmt = new Intl.DateTimeFormat(intlLoc, { month: 'short' });
    const fullFmt = new Intl.DateTimeFormat(intlLoc, { month: 'long', year: 'numeric' });
    const now = new Date();
    const list = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      list.push({
        key,
        shortLabel: shortFmt.format(d),
        fullLabel: fullFmt.format(d),
        year: y,
        monthIdx: m,
      });
    }
    return list;
  }

  function compute12MonthForecast(state) {
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const monthsMeta = buildNext12MonthOptions();
    const CF = App.Cashflow;
    const baseMonthlyIncome = CF
      ? CF.getActiveIncomeEntries(state).reduce((s, item) => s + CF.getMonthlyNormalizedTry(item), 0)
      : App.Store.getTotalIncomeTry();

    const activeSubsMonthly = App.Store.getActiveSubscriptionsTry();
    // Kart taksit giderlerini normal aylık sabitlerden çıkarıp takvim bazlı yansıt (çift sayım yok)
    const expList = state.expenses || [];
    const expIdSet = new Set(expList.map((e) => e.id));
    const normalExpensesMonthly = expList
      .filter((e) => !e.cardInstallmentId)
      .reduce((sum, item) => sum + (Number(item.amountTry) || 0), 0);

    const cardInstTrackers = (state.cardInstallments || [])
      .filter((ci) => (Number(ci.monthlyAmountTry) || 0) > 0)
      .map((ci) => ({
        title: ci.title || tt('life.defaultCardPurchase'),
        monthlyTry: Number(ci.monthlyAmountTry) || 0,
        remainingFuture: Math.max(0, parseInt(ci.remainingInstallments, 10) || 0),
        hasCurrentExp: Boolean(ci.currentExpenseId && expIdSet.has(ci.currentExpenseId)),
      }));

    const activeInstallments =
      state.modules && state.modules.installments
        ? (state.installments || []).filter((i) => i.active && (Number(i.monthlyAmountTry) || 0) > 0)
        : [];
    const fixedInstMonthly = activeInstallments
      .filter((i) => i.type === 'fixed')
      .reduce((s, i) => s + (Number(i.monthlyAmountTry) || 0), 0);
    const finiteInstallments = activeInstallments
      .filter((i) => i.type === 'installment' && (Number(i.remainingMonths) || 0) > 0)
      .map((i) => ({
        title: i.title || tt('life.defaultInstallment'),
        monthlyTry: Number(i.monthlyAmountTry) || 0,
        remaining: Math.max(0, Number(i.remainingMonths) || 0),
      }));

    // Aktif borç simülasyonu (aylık planlı ödeme kalan borç 0'a inince düşer)
    const debtTrackers = (state.debts || [])
      .filter((d) => (Number(d.remainingTry) || 0) > 0 && (Number(d.monthlyPlannedTry) || 0) > 0)
      .map((d) => ({
        title: d.title || tt('life.defaultDebt'),
        balance: Number(d.remainingTry) || 0,
        monthlyTry: Number(d.monthlyPlannedTry) || 0,
        rate: Math.max(0, Number(d.monthlyInterestPct) || 0) / 100,
        finishedMonthIdx: -1,
      }));

    const lifeEvents = Array.isArray(state.lifeEvents) ? state.lifeEvents : [];
    const startCash = App.Store.getPaymentBreakdown().freeCashAfterUpcomingTry;

    let cumulativeTry = startCash;
    let incomeMultiplier = 1;
    let recurringDeltaTry = 0;
    const months = [];
    const reliefBadges = [];

    for (let i = 0; i < 12; i++) {
      const meta = monthsMeta[i];

      // Bu aydan itibaren geçerli sürekli olaylar ve % zamlar
      let onceDeltaTry = 0;
      const monthEvents = [];
      lifeEvents.forEach((ev) => {
        if (ev.monthKey === meta.key) {
          monthEvents.push(ev);
          if (ev.mode === 'once_amount') {
            onceDeltaTry += Number(ev.value) || 0;
          } else if (ev.mode === 'recurring_amount') {
            recurringDeltaTry += Number(ev.value) || 0;
          } else if (ev.mode === 'income_pct') {
            incomeMultiplier *= 1 + (Number(ev.value) || 0) / 100;
          }
        }
      });

      // Taksitler: remaining > i ise bu ay ödenir; remaining === i ise bu ay bitti!
      let instTry = fixedInstMonthly;
      finiteInstallments.forEach((inst) => {
        if (i < inst.remaining) {
          instTry += inst.monthlyTry;
        } else if (i === inst.remaining) {
          reliefBadges.push({
            monthLabel: meta.shortLabel + ' ' + meta.year,
            title: inst.title,
            freedTry: inst.monthlyTry,
          });
        }
      });

      // Kredi kartı taksitleri: 0. ayda güncel gider, 1..remainingFuture aylarında gelecek taksitler
      cardInstTrackers.forEach((ci) => {
        if (i === 0) {
          if (ci.hasCurrentExp) instTry += ci.monthlyTry;
        } else if (i <= ci.remainingFuture) {
          instTry += ci.monthlyTry;
        } else if (i === ci.remainingFuture + 1) {
          reliefBadges.push({
            monthLabel: meta.shortLabel + ' ' + meta.year,
            title: tt('life.cardInstSuffix', { title: ci.title }),
            freedTry: ci.monthlyTry,
          });
        }
      });

      // Borç ödemeleri: kalan > 0 ise öde; bitince rahatlama rozeti ekle
      let debtPayTry = 0;
      debtTrackers.forEach((dt) => {
        if (dt.balance > 0.01) {
          if (dt.rate > 0) dt.balance += dt.balance * dt.rate;
          const pay = Math.min(dt.balance, dt.monthlyTry);
          dt.balance -= pay;
          debtPayTry += pay;
          if (dt.balance <= 0.01 && dt.finishedMonthIdx === -1) {
            dt.balance = 0;
            dt.finishedMonthIdx = i;
            if (i + 1 < 12) {
              const nextMeta = monthsMeta[i + 1];
              reliefBadges.push({
                monthLabel: nextMeta.shortLabel + ' ' + nextMeta.year,
                title: dt.title,
                freedTry: dt.monthlyTry,
              });
            }
          }
        }
      });

      const incomeTry = baseMonthlyIncome * incomeMultiplier;
      const expenseTry = normalExpensesMonthly + activeSubsMonthly + instTry + debtPayTry;
      const netTry = incomeTry - expenseTry + recurringDeltaTry + onceDeltaTry;
      cumulativeTry = i === 0 ? startCash + onceDeltaTry + recurringDeltaTry : cumulativeTry + netTry;

      months.push({
        index: i,
        key: meta.key,
        shortLabel: meta.shortLabel,
        fullLabel: meta.fullLabel,
        incomeTry,
        expenseTry,
        netTry,
        cumulativeTry,
        events: monthEvents,
      });
    }

    let tightest = months[0] || null;
    months.forEach((m) => {
      if (tightest && m.netTry < tightest.netTry) tightest = m;
    });

    return {
      months,
      tightest,
      reliefBadges: reliefBadges.slice(0, 3),
      endBalanceTry: months.length > 0 ? months[months.length - 1].cumulativeTry : 0,
    };
  }

  function openLifeEventModal(state, existing) {
    const { escapeHtml, fromTry, toTry } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = curr.code === 'TRY' ? tt('appShell.currTRY') : curr.label;
    const monthOpts = buildNext12MonthOptions();
    const isEdit = Boolean(existing);
    const curMode = isEdit ? existing.mode : 'once_amount';
    const curValDisp = isEdit
      ? curMode === 'income_pct'
        ? existing.value
        : Math.round(fromTry(existing.value, state.currency, state.rates) * 100) / 100
      : '';

    const html = `
      <form id="life-ev-form" class="form-grid">
        <div class="field">
          <label for="lev-title">${escapeHtml(tt('life.evTitleLabel'))}</label>
          <input id="lev-title" class="input" type="text" required value="${isEdit ? escapeHtml(existing.title) : ''}" placeholder="${escapeHtml(tt('life.evTitlePlaceholder'))}" />
        </div>
        <div class="form-grid cols-2">
          <div class="field">
            <label for="lev-month">${escapeHtml(tt('life.evMonthLabel'))}</label>
            <select id="lev-month" class="select">
              ${monthOpts
                .map(
                  (m) =>
                    `<option value="${m.key}" ${isEdit && existing.monthKey === m.key ? 'selected' : ''}>${escapeHtml(m.fullLabel)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="field">
            <label for="lev-mode">${escapeHtml(tt('life.evModeLabel'))}</label>
            <select id="lev-mode" class="select">
              <option value="once_amount" ${curMode === 'once_amount' ? 'selected' : ''}>${escapeHtml(tt('life.modeOnce'))}</option>
              <option value="recurring_amount" ${curMode === 'recurring_amount' ? 'selected' : ''}>${escapeHtml(tt('life.modeRecurring'))}</option>
              <option value="income_pct" ${curMode === 'income_pct' ? 'selected' : ''}>${escapeHtml(tt('life.modeIncomePct'))}</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label id="lev-val-lbl" for="lev-val">${escapeHtml(tt('life.evValAmtLabel', { curr: currDisp }))}</label>
          <input id="lev-val" class="input" type="number" step="any" required value="${curValDisp}" placeholder="${escapeHtml(tt('life.evValAmtPlaceholder'))}" />
        </div>
        <div class="modal-actions">
          <button type="button" id="lev-cancel" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(isEdit ? tt('common.update') : tt('life.submitAdd'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(isEdit ? tt('life.modalEdit') : tt('life.modalAdd'), html, (root, close) => {
      const modeSel = root.querySelector('#lev-mode');
      const valLbl = root.querySelector('#lev-val-lbl');
      const valInp = root.querySelector('#lev-val');

      function syncLbl() {
        if (modeSel.value === 'income_pct') {
          valLbl.textContent = tt('life.evValPctLabel');
          valInp.placeholder = tt('life.evValPctPlaceholder');
        } else {
          valLbl.textContent = tt('life.evValAmtLabel', { curr: currDisp });
          valInp.placeholder = tt('life.evValAmtPlaceholder');
        }
      }
      modeSel.addEventListener('change', syncLbl);
      syncLbl();

      root.querySelector('#lev-cancel').addEventListener('click', close);
      root.querySelector('#life-ev-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const title = root.querySelector('#lev-title').value.trim();
        const monthKey = root.querySelector('#lev-month').value;
        const mode = modeSel.value;
        const rawVal = parseFloat(valInp.value);
        if (!title || !Number.isFinite(rawVal) || rawVal === 0) return;

        const latest = App.Store.getState();
        const value = mode === 'income_pct' ? rawVal : toTry(rawVal, latest.currency, latest.rates);
        if (isEdit) {
          App.Store.updateLifeEvent(existing.id, { title, monthKey, mode, value });
          App.UI.showToast(tt('life.updatedToast'));
        } else {
          App.Store.addLifeEvent({ title, monthKey, mode, value });
          App.UI.showToast(tt('life.addedToast'));
        }
        close();
      });
    });
  }

  function buildSvgChart(months, state, activeIdx) {
    const W = 720;
    const H = 220;
    const padL = 56;
    const padR = 20;
    const padT = 26;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const step = plotW / months.length;

    const cumVals = months.map((m) => m.cumulativeTry);
    const rawMin = Math.min(0, ...cumVals);
    const rawMax = Math.max(1, ...cumVals);
    const padSpan = (rawMax - rawMin) * 0.12 || 1000;
    const minY = rawMin < 0 ? rawMin - padSpan : 0;
    const maxY = rawMax + padSpan;
    const spanY = Math.max(1, maxY - minY);

    const yOf = (v) => padT + plotH - ((v - minY) / spanY) * plotH;
    const zeroY = yOf(0);
    const maxAbsNet = Math.max(1, ...months.map((m) => Math.abs(m.netTry)));

    // 4 yatay kılavuz çizgisi ve sol Y-ekseni etiketleri
    const gridTicks = [0, 0.33, 0.66, 1].map((t) => {
      const val = minY + spanY * t;
      const y = yOf(val);
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border-subtle)" stroke-opacity="0.55" stroke-dasharray="${t === 0 ? '' : '3 4'}" />
        <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${formatCompactMoney(val, state)}</text>
      `;
    });

    // Kümülatif eğri noktaları ve yumuşatılmış kübik Bézier alan dolgusu
    const pts = months.map((m, i) => ({
      x: padL + i * step + step / 2,
      y: yOf(m.cumulativeTry),
      m,
      i,
    }));

    const clampY = (y) => Math.min(padT + plotH, Math.max(padT, y));
    let linePath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
      linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    const areaPath =
      `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${pts[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`;

    // Etiket çakışmasını engelle: aktif ay öncelikli, komşu etiketler arası min 56px boşluk
    const labelAllowed = new Set();
    if (pts[activeIdx]) labelAllowed.add(activeIdx);
    const placedXs = pts[activeIdx] ? [pts[activeIdx].x] : [];
    pts.forEach((p) => {
      if (p.i === activeIdx) return;
      const wantsLabel = p.i === months.length - 1 || p.m.events.length > 0;
      if (!wantsLabel) return;
      if (placedXs.every((px) => Math.abs(px - p.x) >= 56)) {
        labelAllowed.add(p.i);
        placedXs.push(p.x);
      }
    });

    // Alt kısımda ince aylık net akış çubukları (pozitif yukarı, negatif aşağı) + tıklanabilir sütunlar
    const barMaxH = 34;
    const plotBottom = padT + plotH;
    const colsHtml = pts
      .map((p) => {
        const isAct = p.i === activeIdx;
        const hasEv = p.m.events.length > 0;
        const isPosNet = p.m.netTry >= 0;
        const rawBarH = Math.max(4, (Math.abs(p.m.netTry) / maxAbsNet) * barMaxH);
        const barW = Math.min(18, step * 0.32);
        let barY;
        let barH;
        if (isPosNet) {
          barH = Math.min(rawBarH, Math.max(3, zeroY - padT));
          barY = zeroY - barH;
        } else {
          const roomBelow = plotBottom - zeroY;
          if (roomBelow >= 8) {
            barH = Math.min(rawBarH, roomBelow);
            barY = zeroY;
          } else {
            barH = Math.min(rawBarH, Math.max(3, zeroY - padT));
            barY = zeroY - barH;
          }
        }
        const barFill = isPosNet ? 'rgba(16, 185, 129, 0.38)' : 'rgba(239, 68, 68, 0.45)';
        const showValLabel = labelAllowed.has(p.i);

        return `
          <g class="ltl-col-hit" data-ltl-idx="${p.i}" style="cursor:pointer;">
            <rect x="${(p.x - step / 2).toFixed(1)}" y="${padT}" width="${step.toFixed(1)}" height="${(plotH + padB).toFixed(1)}" fill="${isAct ? 'var(--accent-50)' : 'transparent'}" fill-opacity="${isAct ? '0.6' : '0'}" rx="6" />
            <rect x="${(p.x - barW / 2).toFixed(1)}" y="${barY.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="${barFill}" />
            ${
              isAct
                ? `<line x1="${p.x.toFixed(1)}" y1="${padT}" x2="${p.x.toFixed(1)}" y2="${plotBottom.toFixed(1)}" stroke="var(--accent-600)" stroke-opacity="0.45" stroke-dasharray="2 3" />`
                : ''
            }
            ${
              isAct
                ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9.5" fill="var(--accent-600)" opacity="0.16" />`
                : ''
            }
            <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isAct ? 5.5 : hasEv ? 4.5 : 3.4}" fill="${hasEv ? 'var(--warning)' : 'var(--accent-600)'}" stroke="var(--bg-surface)" stroke-width="2" />
            ${
              showValLabel
                ? `<text x="${p.x.toFixed(1)}" y="${Math.max(14, p.y - 11).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${hasEv ? 'var(--warning-text, #b45309)' : 'var(--text-primary)'}">${formatCompactMoney(p.m.cumulativeTry, state)}</text>`
                : ''
            }
            <text x="${p.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" font-weight="${isAct ? '700' : '500'}" fill="${isAct ? 'var(--text-primary)' : 'var(--text-muted)'}">${p.m.shortLabel}</text>
          </g>
        `;
      })
      .join('');

    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    return `
      <svg class="life-tl-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${App.Utils.escapeHtml(tt('life.chartAria'))}">
        <defs>
          <linearGradient id="ltlAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent-600)" stop-opacity="0.24" />
            <stop offset="100%" stop-color="var(--accent-600)" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridTicks.join('')}
        <path d="${areaPath}" fill="url(#ltlAreaGrad)" />
        <path d="${linePath}" fill="none" stroke="var(--accent-600)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />
        ${colsHtml}
      </svg>
    `;
  }

  function renderLifeTimeline(container) {
    if (!container) return;
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const fc = compute12MonthForecast(state);
    const events = Array.isArray(state.lifeEvents) ? state.lifeEvents : [];
    if (selectedMonthIdx < 0 || selectedMonthIdx >= fc.months.length) selectedMonthIdx = 0;
    const activeMonth = fc.months[selectedMonthIdx] || fc.months[0];

    const tightText = fc.tightest
      ? tt('life.tightestMonthHtml', {
          month: escapeHtml(fc.tightest.fullLabel),
          net: (fc.tightest.netTry >= 0 ? '+' : '') + formatMoney(fc.tightest.netTry, state),
        })
      : '';
    const reliefHtml = fc.reliefBadges
      .map(
        (r) =>
          `<span class="sub-badge">${escapeHtml(tt('life.reliefBadge', { month: r.monthLabel, title: r.title, freed: formatMoney(r.freedTry, state) }))}</span>`
      )
      .join('');

    const activeDetailHtml = activeMonth
      ? `<div class="ltl-inspector">
          <div class="ltl-inspector-title">
            <strong>${escapeHtml(activeMonth.fullLabel)}</strong>
            ${
              activeMonth.events.length > 0
                ? `<span class="sub-badge soon">★ ${activeMonth.events.map((e) => escapeHtml(e.title)).join(', ')}</span>`
                : ''
            }
          </div>
          <div class="ltl-inspector-stats">
            <span>${escapeHtml(tt('life.statIncome'))} <strong style="color:var(--success);">+${formatMoney(activeMonth.incomeTry, state)}</strong></span>
            <span>${escapeHtml(tt('life.statExpense'))} <strong style="color:var(--danger);">-${formatMoney(activeMonth.expenseTry, state)}</strong></span>
            <span>${escapeHtml(tt('life.statNet'))} <strong style="color:${activeMonth.netTry >= 0 ? 'var(--success)' : 'var(--danger)'};">${activeMonth.netTry >= 0 ? '+' : ''}${formatMoney(activeMonth.netTry, state)}</strong></span>
            <span>${escapeHtml(tt('life.statCum'))} <strong style="color:var(--accent-600);">${formatMoney(activeMonth.cumulativeTry, state)}</strong></span>
          </div>
        </div>`
      : '';

    const eventsHtml =
      events.length === 0
        ? `<div class="hint-text" style="margin-top:8px;">${escapeHtml(tt('life.emptyEventsHint'))}</div>`
        : `<div class="life-ev-list">
            ${events
              .map((ev) => {
                const valTxt =
                  ev.mode === 'income_pct'
                    ? tt('life.evPctChip', { sign: ev.value >= 0 ? '+' : '', val: ev.value })
                    : `${ev.value >= 0 ? '+' : ''}${formatMoney(ev.value, state)}${ev.mode === 'recurring_amount' ? tt('common.perMonth') : ''}`;
                return `
                  <div class="life-ev-chip">
                    <span><strong>${escapeHtml(ev.monthKey)}</strong> · ${escapeHtml(ev.title)} (<em>${escapeHtml(valTxt)}</em>)</span>
                    <button type="button" class="btn-icon-sm" data-lev-edit="${ev.id}" title="${escapeHtml(tt('common.edit'))}" aria-label="${escapeHtml(tt('common.edit'))}">${renderIcon('edit', 13)}</button>
                    <button type="button" class="btn-icon-sm" data-lev-del="${ev.id}" title="${escapeHtml(tt('common.delete'))}" aria-label="${escapeHtml(tt('common.delete'))}">${renderIcon('trash', 13)}</button>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    container.innerHTML = `
      <div class="card-header" style="margin-bottom:8px;">
        <div>
          <h2 class="card-title">${renderIcon('activity', 18)} ${escapeHtml(tt('life.title'))}</h2>
          <p class="card-subtitle">${escapeHtml(tt('life.subtitle'))}</p>
        </div>
        <button type="button" id="btn-add-life-ev" class="btn btn-primary btn-sm">
          ${renderIcon('plus', 14)} ${escapeHtml(tt('life.addBtn'))}
        </button>
      </div>

      <div class="life-tl-badges">
        ${tightText ? `<span class="sub-badge ${fc.tightest && fc.tightest.netTry < 0 ? 'urgent' : 'soon'}">${tightText}</span>` : ''}
        <span class="sub-badge">${escapeHtml(tt('life.endBalanceLabel'))} <strong>${formatMoney(fc.endBalanceTry, state)}</strong></span>
        ${reliefHtml}
      </div>

      <div class="life-tl-chart-wrap">${buildSvgChart(fc.months, state, selectedMonthIdx)}</div>
      ${activeDetailHtml}
      ${eventsHtml}
    `;

    container.querySelectorAll('[data-ltl-idx]').forEach((g) => {
      g.addEventListener('click', () => {
        selectedMonthIdx = Number(g.dataset.ltlIdx) || 0;
        renderLifeTimeline(container);
      });
    });

    container.querySelector('#btn-add-life-ev').addEventListener('click', () => {
      openLifeEventModal(App.Store.getState(), null);
    });

    container.querySelectorAll('[data-lev-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ev = (App.Store.getState().lifeEvents || []).find((x) => x.id === btn.dataset.levEdit);
        if (ev) openLifeEventModal(App.Store.getState(), ev);
      });
    });

    container.querySelectorAll('[data-lev-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteLifeEvent(btn.dataset.levDel);
        if (!removed) return;
        App.UI.showToast(tt('life.deletedToast', { title: removed.item.title }), {
          actionLabel: tt('common.undo'),
          duration: 5000,
          onAction: () => {
            App.Store.restoreLifeEvent(removed.item, removed.index);
            App.UI.showToast(tt('life.restoredToast'));
          },
        });
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.LifeTimeline = { renderLifeTimeline, compute12MonthForecast };
})(window);
