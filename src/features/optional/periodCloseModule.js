/* ==========================================================================
   MaaşAkışı - Faz 4: Dönem Kapat, Arşiv Karnesi, Önceki Dönem Kıyas & Yazdır
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function translateCatByNameOrObj(catOrName, state) {
    if (!catOrName) return '';
    if (typeof catOrName === 'object') {
      return App.I18n ? App.I18n.translateCategoryName(catOrName) : catOrName.name || '';
    }
    const cats = (state && state.categories) || [];
    const found = cats.find((c) => c.name === catOrName);
    if (found && App.I18n) return App.I18n.translateCategoryName(found);
    return catOrName;
  }

  function buildPeriodComparisonStrip(state, lastRep) {
    if (!lastRep) return '';
    const { escapeHtml, formatMoney } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const snap = App.Hub.getSnapshot();
    const curPaid = snap.payments.paidTry;
    const prevPaid = Number(lastRep.paidTry) || 0;
    const expDiff = curPaid - prevPaid;

    const curTopCat = snap.breakdown.categoryFlows[0] || null;
    const leakThreshold = Number(state.leakThresholdTry) || 250;
    const curSmall = state.expenses.filter(
      (e) => (Number(e.amountTry) || 0) > 0 && (Number(e.amountTry) || 0) <= leakThreshold
    );
    const curSmallTotal = curSmall.reduce((s, e) => s + (Number(e.amountTry) || 0), 0);
    const prevSmallTotal = Number(lastRep.smallLeakTotalTry) || 0;

    const expTrend =
      expDiff > 0
        ? tt('period.cmpExpUpHtml', { label: escapeHtml(lastRep.label), diff: formatMoney(expDiff, state) })
        : expDiff < 0
        ? tt('period.cmpExpDownHtml', { label: escapeHtml(lastRep.label), diff: formatMoney(Math.abs(expDiff), state) })
        : tt('period.cmpExpSameHtml', { label: escapeHtml(lastRep.label) });

    const bufferLine =
      snap.bufferBalanceTry > 0
        ? tt('period.cmpBufPosHtml', {
            bal: formatMoney(snap.bufferBalanceTry, state),
            net: (snap.bufferPeriodNetTry >= 0 ? '+' : '') + formatMoney(snap.bufferPeriodNetTry, state),
          })
        : escapeHtml(tt('period.cmpBufEmpty'));

    const leakLine =
      curSmallTotal > 0 || prevSmallTotal > 0
        ? `${tt('period.cmpLeakBaseHtml', { total: formatMoney(curSmallTotal, state), count: curSmall.length })}${
            prevSmallTotal > 0 ? ` · ${escapeHtml(tt('period.cmpLeakPrev', { prev: formatMoney(prevSmallTotal, state) }))}` : ''
          }${lastRep.topLeakTitle ? ` · ${tt('period.cmpLeakTopHtml', { title: escapeHtml(lastRep.topLeakTitle) })}` : ''}.`
        : escapeHtml(tt('period.cmpLeakNone'));

    const catLine =
      curTopCat || lastRep.topCategoryName
        ? tt('period.cmpTopCatHtml', {
            cur: escapeHtml(curTopCat ? translateCatByNameOrObj(curTopCat, state) : tt('common.none')),
            prev: escapeHtml(lastRep.topCategoryName ? translateCatByNameOrObj(lastRep.topCategoryName, state) : tt('common.none')),
          })
        : '';

    const inf = snap.inflationPulse;
    const inflationLine = inf
      ? `<div class="inflation-pulse-row">
          🌡️ <strong>${escapeHtml(tt('period.inflationTitle'))}</strong> ${tt('period.inflationBodyHtml', {
            latest: escapeHtml(inf.latestLabel),
            count: inf.comparedCount,
            color: inf.overallPct > 0 ? 'var(--danger)' : 'var(--success)',
            pct: (inf.overallPct >= 0 ? '+' : '') + inf.overallPct,
          })}${
            inf.topRisers.length > 0
              ? ` · ${tt('period.inflationRisersHtml', {
                  list: inf.topRisers
                    .map((r) => `${escapeHtml(translateCatByNameOrObj(r.name, state))} <strong>+${escapeHtml(tt('appShell.pct', { pct: r.pct }))}</strong>`)
                    .join(', '),
                })}`
              : '.'
          }
        </div>`
      : '';

    return `
      <details class="plan-guide-card" style="margin-top:0; margin-bottom:12px;">
        <summary class="plan-guide-summary" style="padding:10px 12px; font-size:0.84rem;">
          <span>📊 ${escapeHtml(tt('period.cmpSummaryTitle', { label: lastRep.label }))}</span>
          <span class="plan-guide-chevron">${escapeHtml(tt('plans.openClose'))} ▾</span>
        </summary>
        <div class="plan-guide-body" style="padding:0 12px 12px; gap:7px; font-size:0.8rem; color:var(--text-secondary);">
          ${inflationLine}
          <div>• ${expTrend}</div>
          <div>• ${bufferLine}</div>
          <div>• ${leakLine}</div>
          ${catLine ? `<div>• ${catLine}</div>` : ''}
        </div>
      </details>
    `;
  }

  function printPeriodReport(rep, state) {
    if (App.PrintReport && App.PrintReport.printArchivedPeriodReport) {
      App.PrintReport.printArchivedPeriodReport(rep);
      return;
    }
    const { escapeHtml, formatMoney, formatDateTr } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const lang = App.I18n ? App.I18n.getLang() : 'tr';
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = curr.code === 'TRY' ? tt('appShell.currTRY') : curr.label;
    const incReal =
      rep.incomeRealizationPct != null
        ? rep.incomeRealizationPct
        : rep.totalIncomeTry > 0
        ? Math.round((rep.receivedIncomeTry / rep.totalIncomeTry) * 100)
        : 0;
    const payReal =
      rep.paymentRealizationPct != null
        ? rep.paymentRealizationPct
        : rep.totalExpensesTry > 0
        ? Math.round((rep.paidTry / rep.totalExpensesTry) * 100)
        : 0;

    const topCatDisp = rep.topCategoryName
      ? translateCatByNameOrObj(rep.topCategoryName, state)
      : tt('common.unspecified');

    const printHtml = `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(tt('period.printTitle', { label: rep.label }))}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; margin: 28px; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 18px; }
    .header h1 { margin: 0; font-size: 20px; }
    .meta { font-size: 12px; color: #475569; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 18px; }
    .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; }
    .box span { display: block; font-size: 11px; color: #64748b; }
    .box strong { font-size: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
    td { padding: 8px 6px; border-bottom: 1px solid #e2e8f0; }
    td:last-child { text-align: right; font-weight: 700; }
    .foot { margin-top: 24px; font-size: 11px; color: #64748b; text-align: center; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(tt('period.printHeading', { label: rep.label }))}</h1>
    <div class="meta">${escapeHtml(tt('period.printMeta', { date: formatDateTr(rep.closedAt), curr: currDisp }))}</div>
  </div>
  <div class="grid">
    <div class="box"><span>${escapeHtml(tt('overview.receivedTotalIncome'))}</span><strong>${formatMoney(rep.receivedIncomeTry, state)} / ${formatMoney(rep.totalIncomeTry, state)} (${escapeHtml(tt('appShell.pct', { pct: incReal }))})</strong></div>
    <div class="box"><span>${escapeHtml(tt('period.paidTotalExpense'))}</span><strong>${formatMoney(rep.paidTry, state)} / ${formatMoney(rep.totalExpensesTry || rep.paidTry, state)} (${escapeHtml(tt('appShell.pct', { pct: payReal }))})</strong></div>
    <div class="box"><span>${escapeHtml(tt('period.netChange'))}</span><strong>${rep.netChangeTry >= 0 ? '+' : ''}${formatMoney(rep.netChangeTry, state)}</strong></div>
    <div class="box"><span>${escapeHtml(tt('period.endBuffer'))}</span><strong>${formatMoney(rep.bufferBalanceTry || 0, state)}</strong></div>
  </div>
  <table>
    <tr><td>${escapeHtml(tt('period.topCategory'))}</td><td>${escapeHtml(topCatDisp)}${rep.topCategoryPct ? ' (' + escapeHtml(tt('appShell.pct', { pct: rep.topCategoryPct })) + ')' : ''}</td></tr>
    <tr><td>${escapeHtml(tt('period.tagDistRow'))}</td><td>${escapeHtml(tt('appShell.pct', { pct: rep.essentialPct || 0 }))} / ${escapeHtml(tt('appShell.pct', { pct: rep.plannedPct || 0 }))} / ${escapeHtml(tt('appShell.pct', { pct: rep.discretionaryPct || 0 }))}</td></tr>
    <tr><td>${escapeHtml(tt('period.upcomingAtClose'))}</td><td>${formatMoney(rep.upcomingTry || 0, state)}</td></tr>
    <tr><td>${escapeHtml(tt('period.smallLeaksRow'))}</td><td>${formatMoney(rep.smallLeakTotalTry || 0, state)}${rep.topLeakTitle ? ' (' + escapeHtml(rep.topLeakTitle) + ')' : ''}</td></tr>
  </table>
  <div class="foot">${escapeHtml(tt('period.printFooter'))}</div>
</body>
</html>`;

    const win = global.open('', '_blank', 'width=760,height=640');
    if (win) {
      win.document.open();
      win.document.write(printHtml);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 250);
    } else {
      global.print();
    }
  }

  function renderPeriodCloseSection(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, formatDateTr } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const history = state.periodHistory || [];
    const lastRep = history[0] || null;
    const backupInfo =
      App.Backup && App.Backup.getBackupStatusInfo
        ? App.Backup.getBackupStatusInfo(state)
        : { level: 'empty', message: null };

    const reminderHtml = backupInfo.message
      ? `<div class="backup-reminder-strip status-${backupInfo.level}">
          <span>${backupInfo.level === 'good' ? '✓' : '💾'} ${escapeHtml(backupInfo.message)}</span>
          ${backupInfo.level === 'warning' ? `<button type="button" id="pc-quick-backup-btn" class="tag-reset-btn">${escapeHtml(tt('period.quickBackupBtn'))}</button>` : ''}
        </div>`
      : '';

    const historyHtml =
      history.length === 0
        ? App.UI.renderEmptyState({
            iconName: 'calendar',
            title: tt('period.emptyTitle'),
            desc: tt('period.emptyDesc'),
            actionId: 'empty-close-period-btn',
            actionLabel: tt('period.emptyAction'),
            compact: true,
          })
        : `<div class="list-stack" style="margin-top:10px;">
            ${history
              .slice(0, 8)
              .map((rep) => {
                const incReal =
                  rep.incomeRealizationPct != null
                    ? rep.incomeRealizationPct
                    : rep.totalIncomeTry > 0
                    ? Math.round((rep.receivedIncomeTry / rep.totalIncomeTry) * 100)
                    : 0;
                const payReal =
                  rep.paymentRealizationPct != null
                    ? rep.paymentRealizationPct
                    : rep.totalExpensesTry > 0
                    ? Math.round((rep.paidTry / rep.totalExpensesTry) * 100)
                    : 0;
                const topCatDisp = rep.topCategoryName
                  ? translateCatByNameOrObj(rep.topCategoryName, state)
                  : '';
                return `
                  <button type="button" class="period-report-row clickable" data-open-report="${rep.id}">
                    <div class="period-report-top">
                      <strong>${escapeHtml(rep.label)}</strong>
                      <span class="period-open-cue">${escapeHtml(tt('period.rowCue', { date: formatDateTr(rep.closedAt) }))}</span>
                    </div>
                    <div class="period-report-metrics">
                      <span>${escapeHtml(tt('period.rowIncome'))} <strong style="color:var(--success);">${formatMoney(rep.receivedIncomeTry, state)}</strong>${incReal < 100 && rep.totalIncomeTry > 0 ? escapeHtml(tt('period.pctReceived', { pct: incReal })) : ''}</span>
                      <span>${escapeHtml(tt('period.rowExpense'))} <strong style="color:var(--danger);">${formatMoney(rep.paidTry, state)}</strong>${payReal < 100 && rep.totalExpensesTry > 0 ? escapeHtml(tt('period.pctPaid', { pct: payReal })) : ''}</span>
                      <span>${escapeHtml(tt('period.rowNet'))} <strong style="color:${rep.netChangeTry >= 0 ? 'var(--success)' : 'var(--danger)'};">${rep.netChangeTry >= 0 ? '+' : ''}${formatMoney(rep.netChangeTry, state)}</strong></span>
                      ${topCatDisp ? `<span>${escapeHtml(tt('period.rowTopCat'))} <strong>${escapeHtml(topCatDisp)}</strong></span>` : ''}
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>`;

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">${renderIcon('calendar', 18)} ${escapeHtml(tt('period.sectionTitle'))}</h2>
          <p class="card-subtitle">${escapeHtml(tt('period.sectionSub'))}</p>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" id="open-wrapped-story-btn" class="btn btn-secondary btn-sm">
            ✨ ${escapeHtml(tt('period.watchStoryBtn'))}
          </button>
          <button type="button" id="open-period-close-btn" class="btn btn-primary btn-sm">
            ${escapeHtml(tt('period.closePeriodBtn'))}
          </button>
        </div>
      </div>
      ${reminderHtml}
      ${buildPeriodComparisonStrip(state, lastRep)}
      ${historyHtml}
    `;

    const quickBkp = container.querySelector('#pc-quick-backup-btn');
    if (quickBkp) {
      quickBkp.addEventListener('click', () => {
        App.Backup.exportJson();
        App.UI.showToast(tt('period.jsonBackupToast'));
      });
    }

    const storyBtn = container.querySelector('#open-wrapped-story-btn');
    if (storyBtn) {
      storyBtn.addEventListener('click', () => {
        if (App.Features.WrappedStory) App.Features.WrappedStory.openWrappedStoryModal();
      });
    }

    container.querySelector('#open-period-close-btn').addEventListener('click', () => {
      openClosePeriodModal(state);
    });
    const emptyCloseBtn = container.querySelector('#empty-close-period-btn');
    if (emptyCloseBtn) {
      emptyCloseBtn.addEventListener('click', () => openClosePeriodModal(state));
    }

    container.querySelectorAll('[data-open-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rep = history.find((r) => r.id === btn.dataset.openReport);
        if (rep) openPastPeriodDetailModal(rep, state);
      });
    });
  }

  function openPastPeriodDetailModal(rep, state) {
    const { escapeHtml, formatMoney, formatDateTr } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const incReal =
      rep.incomeRealizationPct != null
        ? rep.incomeRealizationPct
        : rep.totalIncomeTry > 0
        ? Math.round((rep.receivedIncomeTry / rep.totalIncomeTry) * 100)
        : 0;
    const payReal =
      rep.paymentRealizationPct != null
        ? rep.paymentRealizationPct
        : rep.totalExpensesTry > 0
        ? Math.round((rep.paidTry / rep.totalExpensesTry) * 100)
        : 0;
    const topCatDisp = rep.topCategoryName
      ? translateCatByNameOrObj(rep.topCategoryName, state)
      : tt('common.none');

    const html = `
      <div class="form-grid">
        <div class="hint-text">${escapeHtml(tt('period.closedAtLabel'))} <strong>${escapeHtml(formatDateTr(rep.closedAt))}</strong></div>
        <div class="period-preview-box">
          <div class="period-preview-row"><span>${escapeHtml(tt('overview.receivedTotalIncome'))}</span><strong style="color:var(--success);">${formatMoney(rep.receivedIncomeTry, state)} / ${formatMoney(rep.totalIncomeTry, state)} (${escapeHtml(tt('appShell.pct', { pct: incReal }))})</strong></div>
          <div class="period-preview-row"><span>${escapeHtml(tt('period.paidTotalExpense'))}</span><strong style="color:var(--danger);">${formatMoney(rep.paidTry, state)} / ${formatMoney(rep.totalExpensesTry || rep.paidTry, state)} (${escapeHtml(tt('appShell.pct', { pct: payReal }))})</strong></div>
          <div class="period-preview-row"><span>${escapeHtml(tt('period.upcomingAtClose'))}</span><strong>${formatMoney(rep.upcomingTry || 0, state)}</strong></div>
          <div class="period-preview-row"><span>${escapeHtml(tt('period.topCategory'))}</span><strong>${escapeHtml(topCatDisp)}${rep.topCategoryPct ? ' (' + escapeHtml(tt('appShell.pct', { pct: rep.topCategoryPct })) + ')' : ''}</strong></div>
          <div class="period-preview-row"><span>${escapeHtml(tt('period.tagShortRow'))}</span><strong>${escapeHtml(tt('appShell.pct', { pct: rep.essentialPct || 0 }))} / ${escapeHtml(tt('appShell.pct', { pct: rep.plannedPct || 0 }))} / ${escapeHtml(tt('appShell.pct', { pct: rep.discretionaryPct || 0 }))}</strong></div>
          <div class="period-preview-row"><span>${escapeHtml(tt('period.smallLeaksShort'))}</span><strong>${formatMoney(rep.smallLeakTotalTry || 0, state)}${rep.topLeakTitle ? ' · ' + escapeHtml(rep.topLeakTitle) : ''}</strong></div>
          <div class="period-preview-row"><span>${escapeHtml(tt('period.endBuffer'))}</span><strong style="color:#0d9488;">${formatMoney(rep.bufferBalanceTry || 0, state)}</strong></div>
          <div class="period-preview-row" style="border-top:1px solid var(--border-subtle); padding-top:8px;">
            <span>${escapeHtml(tt('period.netChange'))}</span>
            <strong style="color:${rep.netChangeTry >= 0 ? 'var(--success)' : 'var(--danger)'};">
              ${rep.netChangeTry >= 0 ? '+' : ''}${formatMoney(rep.netChangeTry, state)}
            </strong>
          </div>
        </div>
        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="rep-print-btn" class="btn btn-secondary btn-sm">🖨 ${escapeHtml(tt('period.printPdfBtn'))}</button>
          <button type="button" id="rep-detail-close" class="btn btn-primary btn-sm">${escapeHtml(tt('common.close'))}</button>
        </div>
      </div>
    `;
    App.UI.openModal(tt('period.detailModalTitle', { label: rep.label }), html, (root, close) => {
      root.querySelector('#rep-detail-close').addEventListener('click', close);
      root.querySelector('#rep-print-btn').addEventListener('click', () => {
        printPeriodReport(rep, state);
      });
    });
  }

  function openClosePeriodModal(state) {
    const { escapeHtml, formatMoney } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const intlLoc = App.I18n ? App.I18n.getIntlLocale() : 'tr-TR';
    const inc = App.Store.getIncomeStatusTotals();
    const pay = App.Store.getPaymentBreakdown();
    const totalExp = App.Store.getTotalExpensesTry();
    const breakdown = App.Store.getBudgetBreakdown();
    const topCat = breakdown.categoryFlows[0] || null;

    let plannedTry = 0;
    let keyfiTry = 0;
    let essentialTry = 0;
    state.expenses.forEach((e) => {
      const amt = Number(e.amountTry) || 0;
      if (e.tagId === 'tag_planli') plannedTry += amt;
      else if (e.tagId === 'tag_keyfi') keyfiTry += amt;
      else if (e.tagId === 'tag_zorunlu') essentialTry += amt;
    });
    const expBase = Math.max(totalExp, 1);
    const incReal = inc.totalTry > 0 ? Math.round((inc.receivedTry / inc.totalTry) * 100) : 0;
    const payReal = totalExp > 0 ? Math.round((pay.paidTry / totalExp) * 100) : 0;
    const netTry = inc.receivedTry - pay.paidTry;
    const surplusTry = Math.max(0, pay.freeCashAfterUpcomingTry);
    const defaultLabel = new Intl.DateTimeFormat(intlLoc, {
      month: 'long',
      year: 'numeric',
    }).format(new Date());

    const goals = Array.isArray(state.goals) ? state.goals : [];
    const debts = Array.isArray(state.debts) ? state.debts : [];
    const activeDebts = debts.filter((d) => (Number(d.remainingTry) || 0) > 0);
    const clearedDebts = debts.filter((d) => (Number(d.remainingTry) || 0) <= 0);

    const activeSubs = (state.subscriptions || []).filter((s) => s.active);
    const recurringExpenses = (state.expenses || []).filter((e) => e.isRecurring);
    const allInst = (state.installments || []).filter((i) => i.active);
    const finishingInst = allInst.filter((i) => i.type === 'installment' && (Number(i.remainingMonths) || 0) <= 1);
    const continuingInst = allInst.filter((i) => i.type === 'fixed' || (Number(i.remainingMonths) || 0) > 1);
    const allCardInst = Array.isArray(state.cardInstallments) ? state.cardInstallments : [];
    const finishingCardInst = allCardInst.filter((ci) => (Number(ci.remainingInstallments) || 0) <= 0);
    const continuingCardInst = allCardInst.filter((ci) => (Number(ci.remainingInstallments) || 0) > 0);

    // Sihirbaz durumu
    const wiz = {
      step: 1,
      label: defaultLabel,
      surplusAction: surplusTry > 0 ? 'buffer' : 'none',
      surplusGoalId: goals[0] ? goals[0].id : '',
      surplusDebtId: activeDebts[0] ? activeDebts[0].id : '',
      carrySubIds: activeSubs.map((s) => s.id),
      carryInstIds: continuingInst.map((i) => i.id),
      carryCardInstIds: continuingCardInst.map((ci) => ci.id),
      carryRecurringExpenseIds: recurringExpenses.map((e) => e.id),
      clearExpenses: true,
      resetPayments: true,
      resetIncomeStatus: true,
    };

    const celebrations = [];
    finishingInst.forEach((i) => {
      celebrations.push({
        title: i.title,
        freedTry: Number(i.monthlyAmountTry) || 0,
        kind: tt('period.celebInst'),
      });
    });
    finishingCardInst.forEach((ci) => {
      celebrations.push({
        title: tt('period.celebCardTitle', { title: ci.title }),
        freedTry: Number(ci.monthlyAmountTry) || 0,
        kind: tt('period.celebCardInst'),
      });
    });
    clearedDebts.forEach((d) => {
      celebrations.push({
        title: d.title,
        freedTry: Number(d.monthlyPlannedTry) || 0,
        kind: tt('period.celebDebt'),
      });
    });

    function commitClose(close) {
      App.Store.closeCurrentPeriod({
        label: wiz.label.trim() || defaultLabel,
        clearExpenses: wiz.clearExpenses,
        resetPayments: wiz.resetPayments,
        resetIncomeStatus: wiz.resetIncomeStatus,
        surplusAction: wiz.surplusAction,
        surplusTry: surplusTry,
        surplusGoalId: wiz.surplusGoalId,
        surplusDebtId: wiz.surplusDebtId,
        carrySubIds: wiz.carrySubIds,
        carryInstIds: wiz.carryInstIds,
        carryCardInstIds: wiz.carryCardInstIds,
        carryRecurringExpenseIds: wiz.carryRecurringExpenseIds,
        dropClearedDebts: true,
      });
      App.UI.showToast(tt('period.closedToast'));
      close();
    }

    function renderStep(root, close) {
      const stepIndicator = `
        <div class="wiz-steps">
          <span class="wiz-step-pill ${wiz.step === 1 ? 'active' : 'done'}">${escapeHtml(tt('period.step1'))}</span>
          <span class="wiz-step-pill ${wiz.step === 2 ? 'active' : ''}">${escapeHtml(tt('period.step2'))}</span>
        </div>
      `;

      if (wiz.step === 1) {
        const surplusHtml =
          surplusTry > 0
            ? `<div class="wiz-surplus-box">
                <div style="font-weight:700; font-size:0.86rem; margin-bottom:6px;">
                  ${tt('period.surplusPromptHtml', { amount: formatMoney(surplusTry, state) })}
                </div>
                <div class="wiz-radio-list">
                  <label class="wiz-radio-item">
                    <input type="radio" name="wiz-surplus" value="buffer" ${wiz.surplusAction === 'buffer' ? 'checked' : ''} />
                    <span>🐷 ${escapeHtml(tt('period.surplusBuffer'))}</span>
                  </label>
                  ${
                    goals.length > 0
                      ? `<label class="wiz-radio-item has-select">
                          <input type="radio" name="wiz-surplus" value="goal" ${wiz.surplusAction === 'goal' ? 'checked' : ''} />
                          <span>🎯 ${escapeHtml(tt('period.surplusGoal'))}</span>
                          <select id="wiz-goal-sel" class="select wiz-inline-sel">
                            ${goals.map((g) => `<option value="${g.id}" ${g.id === wiz.surplusGoalId ? 'selected' : ''}>${escapeHtml(g.icon || '🎯')} ${escapeHtml(g.title)}</option>`).join('')}
                          </select>
                        </label>`
                      : ''
                  }
                  ${
                    activeDebts.length > 0
                      ? `<label class="wiz-radio-item has-select">
                          <input type="radio" name="wiz-surplus" value="debt" ${wiz.surplusAction === 'debt' ? 'checked' : ''} />
                          <span>💳 ${escapeHtml(tt('period.surplusDebt'))}</span>
                          <select id="wiz-debt-sel" class="select wiz-inline-sel">
                            ${activeDebts.map((d) => `<option value="${d.id}" ${d.id === wiz.surplusDebtId ? 'selected' : ''}>${escapeHtml(d.title)} (${formatMoney(d.remainingTry, state)})</option>`).join('')}
                          </select>
                        </label>`
                      : ''
                  }
                  <label class="wiz-radio-item">
                    <input type="radio" name="wiz-surplus" value="carry" ${wiz.surplusAction === 'carry' ? 'checked' : ''} />
                    <span>➡️ ${escapeHtml(tt('period.surplusCarry'))}</span>
                  </label>
                </div>
              </div>`
            : `<div class="hint-text" style="padding:4px 0;">${escapeHtml(tt('period.noSurplusHint'))}</div>`;

        const ePct = totalExp > 0 ? Math.round((essentialTry / expBase) * 100) : 0;
        const pPct = totalExp > 0 ? Math.round((plannedTry / expBase) * 100) : 0;
        const dPct = totalExp > 0 ? Math.round((keyfiTry / expBase) * 100) : 0;

        root.innerHTML = `
          <div class="form-grid">
            ${stepIndicator}
            <div class="period-preview-box">
              <div class="period-preview-row"><span>${escapeHtml(tt('overview.receivedTotalIncome'))}</span><strong style="color:var(--success);">${formatMoney(inc.receivedTry, state)} / ${formatMoney(inc.totalTry, state)} (${escapeHtml(tt('appShell.pct', { pct: incReal }))})</strong></div>
              <div class="period-preview-row"><span>${escapeHtml(tt('period.paidTotalExpense'))}</span><strong style="color:var(--danger);">${formatMoney(pay.paidTry, state)} / ${formatMoney(totalExp, state)} (${escapeHtml(tt('appShell.pct', { pct: payReal }))})</strong></div>
              <div class="period-preview-row"><span>${escapeHtml(tt('period.topAndTags'))}</span><strong>${escapeHtml(topCat ? translateCatByNameOrObj(topCat, state) : tt('common.none'))} · ${escapeHtml(tt('appShell.pct', { pct: ePct }))}${escapeHtml(tt('period.tagShortE'))} / ${escapeHtml(tt('appShell.pct', { pct: pPct }))}${escapeHtml(tt('period.tagShortP'))} / ${escapeHtml(tt('appShell.pct', { pct: dPct }))}${escapeHtml(tt('period.tagShortD'))}</strong></div>
              <div class="period-preview-row" style="border-top:1px solid var(--border-subtle); padding-top:6px;">
                <span>${escapeHtml(tt('period.netChange'))}</span>
                <strong style="color:${netTry >= 0 ? 'var(--success)' : 'var(--danger)'};">${netTry >= 0 ? '+' : ''}${formatMoney(netTry, state)}</strong>
              </div>
            </div>

            <div class="field">
              <label for="pc-label">${escapeHtml(tt('period.closingLabel'))}</label>
              <input id="pc-label" class="input" type="text" required value="${escapeHtml(wiz.label)}" />
            </div>

            ${surplusHtml}

            <div class="modal-actions" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
              <button type="button" id="wiz-cancel" class="btn btn-secondary btn-sm">${escapeHtml(tt('common.cancel'))}</button>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" id="wiz-quick-done" class="btn btn-secondary btn-sm" title="${escapeHtml(tt('period.quickCloseTitle'))}">${escapeHtml(tt('period.quickCloseBtn'))}</button>
                <button type="button" id="wiz-next" class="btn btn-primary btn-sm">${escapeHtml(tt('period.nextStepBtn'))} →</button>
              </div>
            </div>
          </div>
        `;

        const lblInput = root.querySelector('#pc-label');
        lblInput.addEventListener('input', () => {
          wiz.label = lblInput.value;
        });
        root.querySelectorAll('input[name="wiz-surplus"]').forEach((r) => {
          r.addEventListener('change', () => {
            wiz.surplusAction = r.value;
          });
        });
        const gSel = root.querySelector('#wiz-goal-sel');
        if (gSel) {
          gSel.addEventListener('change', () => {
            wiz.surplusGoalId = gSel.value;
            wiz.surplusAction = 'goal';
            const radio = root.querySelector('input[name="wiz-surplus"][value="goal"]');
            if (radio) radio.checked = true;
          });
        }
        const dSel = root.querySelector('#wiz-debt-sel');
        if (dSel) {
          dSel.addEventListener('change', () => {
            wiz.surplusDebtId = dSel.value;
            wiz.surplusAction = 'debt';
            const radio = root.querySelector('input[name="wiz-surplus"][value="debt"]');
            if (radio) radio.checked = true;
          });
        }

        root.querySelector('#wiz-cancel').addEventListener('click', close);
        root.querySelector('#wiz-quick-done').addEventListener('click', () => commitClose(close));
        root.querySelector('#wiz-next').addEventListener('click', () => {
          wiz.step = 2;
          renderStep(root, close);
        });
        return;
      }

      // Adım 2: Bitenleri Kutlama & Otomatik Devir Onayı
      const celebHtml =
        celebrations.length > 0
          ? `<div class="wiz-celeb-box">
              ${celebrations
                .map(
                  (c) => `
                <div class="wiz-celeb-badge">
                  🎉 ${
                    c.freedTry > 0
                      ? tt('period.celebFreedHtml', { title: escapeHtml(c.title), amount: formatMoney(c.freedTry, state) })
                      : tt('period.celebDroppedHtml', { title: escapeHtml(c.title) })
                  }
                </div>
              `
                )
                .join('')}
            </div>`
          : '';

      const subsCheckHtml =
        activeSubs.length > 0
          ? `<div class="wiz-check-group">
              <div class="item-meta" style="font-weight:700; margin-bottom:4px;">${escapeHtml(tt('period.carrySubsTitle', { count: activeSubs.length }))}</div>
              ${activeSubs
                .map(
                  (s) => `
                <label class="wiz-check-row">
                  <input type="checkbox" data-wiz-sub="${s.id}" ${wiz.carrySubIds.includes(s.id) ? 'checked' : ''} />
                  <span>${escapeHtml(s.name)}</span>
                  <strong>${formatMoney(s.amountTry, state)}${s.billingCycle === 'yearly' ? `<span class="wiz-cycle-tag">(${escapeHtml(tt('subs.cycleYearly'))})</span>` : ''}</strong>
                </label>
              `
                )
                .join('')}
            </div>`
          : '';

      const instCheckHtml =
        continuingInst.length > 0
          ? `<div class="wiz-check-group">
              <div class="item-meta" style="font-weight:700; margin-bottom:4px;">${escapeHtml(tt('period.carryInstTitle', { count: continuingInst.length }))}</div>
              ${continuingInst
                .map(
                  (i) => `
                <label class="wiz-check-row">
                  <input type="checkbox" data-wiz-inst="${i.id}" ${wiz.carryInstIds.includes(i.id) ? 'checked' : ''} />
                  <span>${escapeHtml(i.title)} ${escapeHtml(i.type === 'installment' ? tt('period.instRemMonths', { n: Math.max(0, (Number(i.remainingMonths) || 0) - 1) }) : tt('period.fixedParen'))}</span>
                  <strong>${formatMoney(i.monthlyAmountTry, state)}</strong>
                </label>
              `
                )
                .join('')}
            </div>`
          : '';

      const cardInstCheckHtml =
        continuingCardInst.length > 0
          ? `<div class="wiz-check-group">
              <div class="item-meta" style="font-weight:700; margin-bottom:4px;">${escapeHtml(tt('period.carryCardInstTitle', { count: continuingCardInst.length }))}</div>
              ${continuingCardInst
                .map((ci) => {
                  const card = App.Store.getAccountById ? App.Store.getAccountById(ci.accountId) : null;
                  const nextNum = Math.min(ci.installmentCount, (parseInt(ci.currentInstallment, 10) || 1) + 1);
                  return `
                    <label class="wiz-check-row">
                      <input type="checkbox" data-wiz-cc-inst="${ci.id}" ${wiz.carryCardInstIds.includes(ci.id) ? 'checked' : ''} />
                      <span>💳 ${escapeHtml(ci.title)}${card ? ` (${escapeHtml(card.name)})` : ''} · <strong>${nextNum}/${ci.installmentCount}</strong></span>
                      <strong>${formatMoney(ci.monthlyAmountTry, state)}${escapeHtml(tt('common.perMonth'))}</strong>
                    </label>
                  `;
                })
                .join('')}
            </div>`
          : '';

      const recurringExpCheckHtml =
        recurringExpenses.length > 0
          ? `<div class="wiz-check-group">
              <div class="item-meta" style="font-weight:700; margin-bottom:4px;">${escapeHtml(tt('period.carryRecExpTitle', { count: recurringExpenses.length }))}</div>
              ${recurringExpenses
                .map(
                  (e) => `
                <label class="wiz-check-row">
                  <input type="checkbox" data-wiz-rec-exp="${e.id}" ${wiz.carryRecurringExpenseIds.includes(e.id) ? 'checked' : ''} />
                  <span>🔁 ${escapeHtml(e.title)}</span>
                  <strong>${formatMoney(e.amountTry, state)}</strong>
                </label>
              `
                )
                .join('')}
            </div>`
          : '';

      root.innerHTML = `
        <div class="form-grid">
          ${stepIndicator}
          ${celebHtml}
          ${subsCheckHtml}
          ${instCheckHtml}
          ${cardInstCheckHtml}
          ${recurringExpCheckHtml}

          <div class="form-grid" style="gap:6px; font-size:0.82rem; color:var(--text-secondary);">
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
              <input id="pc-clear-exp" type="checkbox" ${wiz.clearExpenses ? 'checked' : ''} />
              ${escapeHtml(tt('period.optClearExp'))}
            </label>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
              <input id="pc-reset-pay" type="checkbox" ${wiz.resetPayments ? 'checked' : ''} />
              ${escapeHtml(tt('period.optResetPay'))}
            </label>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
              <input id="pc-reset-inc" type="checkbox" ${wiz.resetIncomeStatus ? 'checked' : ''} />
              ${escapeHtml(tt('period.optResetInc'))}
            </label>
          </div>

          <div class="modal-actions" style="justify-content:space-between;">
            <button type="button" id="wiz-back" class="btn btn-secondary btn-sm">← ${escapeHtml(tt('period.backBtn'))}</button>
            <button type="button" id="wiz-finish" class="btn btn-primary btn-sm">✓ ${escapeHtml(tt('period.finishBtn'))}</button>
          </div>
        </div>
      `;

      root.querySelectorAll('[data-wiz-sub]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const id = chk.dataset.wizSub;
          if (chk.checked && !wiz.carrySubIds.includes(id)) wiz.carrySubIds.push(id);
          else if (!chk.checked) wiz.carrySubIds = wiz.carrySubIds.filter((x) => x !== id);
        });
      });

      root.querySelectorAll('[data-wiz-inst]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const id = chk.dataset.wizInst;
          if (chk.checked && !wiz.carryInstIds.includes(id)) wiz.carryInstIds.push(id);
          else if (!chk.checked) wiz.carryInstIds = wiz.carryInstIds.filter((x) => x !== id);
        });
      });

      root.querySelectorAll('[data-wiz-cc-inst]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const id = chk.dataset.wizCcInst;
          if (chk.checked && !wiz.carryCardInstIds.includes(id)) wiz.carryCardInstIds.push(id);
          else if (!chk.checked) wiz.carryCardInstIds = wiz.carryCardInstIds.filter((x) => x !== id);
        });
      });

      root.querySelectorAll('[data-wiz-rec-exp]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const id = chk.dataset.wizRecExp;
          if (chk.checked && !wiz.carryRecurringExpenseIds.includes(id)) wiz.carryRecurringExpenseIds.push(id);
          else if (!chk.checked) wiz.carryRecurringExpenseIds = wiz.carryRecurringExpenseIds.filter((x) => x !== id);
        });
      });

      root.querySelector('#pc-clear-exp').addEventListener('change', (e) => {
        wiz.clearExpenses = e.target.checked;
      });
      root.querySelector('#pc-reset-pay').addEventListener('change', (e) => {
        wiz.resetPayments = e.target.checked;
      });
      root.querySelector('#pc-reset-inc').addEventListener('change', (e) => {
        wiz.resetIncomeStatus = e.target.checked;
      });

      root.querySelector('#wiz-back').addEventListener('click', () => {
        wiz.step = 1;
        renderStep(root, close);
      });
      root.querySelector('#wiz-finish').addEventListener('click', () => commitClose(close));
    }

    App.UI.openModal(tt('period.wizModalTitle'), '<div id="wiz-root"></div>', (root, close) => {
      renderStep(root, close);
    });
  }

  App.Features = App.Features || {};
  App.Features.PeriodCloseModule = { renderPeriodCloseSection, openClosePeriodModal, printPeriodReport };
})(window);
