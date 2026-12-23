/* ==========================================================================
   MaaşAkışı - Faz 4: Dönem Kapat, Arşiv Karnesi, Önceki Dönem Kıyas & Yazdır
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function buildPeriodComparisonStrip(state, lastRep) {
    if (!lastRep) return '';
    const { escapeHtml, formatMoney } = App.Utils;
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
        ? `Ödenen giderler geçen döneme (${escapeHtml(lastRep.label)}) göre <strong>+${formatMoney(expDiff, state)}</strong> arttı.`
        : expDiff < 0
        ? `Ödenen giderler geçen döneme (${escapeHtml(lastRep.label)}) göre <strong>${formatMoney(Math.abs(expDiff), state)}</strong> daha düşük.`
        : `Ödenen giderler geçen dönem (${escapeHtml(lastRep.label)}) ile aynı seviyede.`;

    const bufferLine =
      snap.bufferBalanceTry > 0
        ? `Tampon Kavanozu şu an <strong>${formatMoney(snap.bufferBalanceTry, state)}</strong> koruma sağlıyor (bu dönem net: <strong>${snap.bufferPeriodNetTry >= 0 ? '+' : ''}${formatMoney(snap.bufferPeriodNetTry, state)}</strong>).`
        : 'Tampon Kavanozu henüz boş; artan tutarlardan aktarım yaparak koruma oluşturabilirsin.';

    const leakLine =
      curSmallTotal > 0 || prevSmallTotal > 0
        ? `Küçük harcamalar bu dönem <strong>${formatMoney(curSmallTotal, state)}</strong> (${curSmall.length} kayıt)${
            prevSmallTotal > 0 ? ` · Önceki dönem: ${formatMoney(prevSmallTotal, state)}` : ''
          }${lastRep.topLeakTitle ? ` · Önceki en sık: <strong>${escapeHtml(lastRep.topLeakTitle)}</strong>` : ''}.`
        : 'Eşik altında biriken belirgin bir sızıntı görünmüyor.';

    const catLine =
      curTopCat || lastRep.topCategoryName
        ? `Baskın kategori: Bu dönem <strong>${escapeHtml(curTopCat ? curTopCat.name : 'Yok')}</strong> · Önceki dönem <strong>${escapeHtml(lastRep.topCategoryName || 'Yok')}</strong>.`
        : '';

    const inf = snap.inflationPulse;
    const inflationLine = inf
      ? `<div class="inflation-pulse-row">
          🌡️ <strong>Kişisel Enflasyon Nabzı:</strong> Son dönem (${escapeHtml(inf.latestLabel)}) harcama sepetin önceki ${inf.comparedCount} dönem ortalamasına göre
          <strong style="color:${inf.overallPct > 0 ? 'var(--danger)' : 'var(--success)'};">${inf.overallPct >= 0 ? '+' : ''}%${inf.overallPct}</strong> değişti${
            inf.topRisers.length > 0
              ? ` · ${inf.topRisers.map((r) => `${escapeHtml(r.name)} <strong>+%${r.pct}</strong>`).join(', ')} arttı.`
              : '.'
          }
        </div>`
      : '';

    return `
      <details class="plan-guide-card" style="margin-top:0; margin-bottom:12px;">
        <summary class="plan-guide-summary" style="padding:10px 12px; font-size:0.84rem;">
          <span>📊 Önceki Dönemle Kıyas & Sızıntı Özeti (${escapeHtml(lastRep.label)} vs. Şimdi)</span>
          <span class="plan-guide-chevron">Aç / Kapat ▾</span>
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
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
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

    const printHtml = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>Denkva — ${escapeHtml(rep.label)} Dönem Özeti</title>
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
    <h1>Denkva — ${escapeHtml(rep.label)} Dönem Karnesi</h1>
    <div class="meta">Kapanış: ${escapeHtml(formatDateTr(rep.closedAt))} · Birim: ${escapeHtml(curr.label)}</div>
  </div>
  <div class="grid">
    <div class="box"><span>Alınan / Toplam Gelir</span><strong>${formatMoney(rep.receivedIncomeTry, state)} / ${formatMoney(rep.totalIncomeTry, state)} (%${incReal})</strong></div>
    <div class="box"><span>Ödenen / Toplam Gider</span><strong>${formatMoney(rep.paidTry, state)} / ${formatMoney(rep.totalExpensesTry || rep.paidTry, state)} (%${payReal})</strong></div>
    <div class="box"><span>Net Dönem Değişimi</span><strong>${rep.netChangeTry >= 0 ? '+' : ''}${formatMoney(rep.netChangeTry, state)}</strong></div>
    <div class="box"><span>Dönem Sonu Tampon</span><strong>${formatMoney(rep.bufferBalanceTry || 0, state)}</strong></div>
  </div>
  <table>
    <tr><td>En Çok Tutan Kategori</td><td>${escapeHtml(rep.topCategoryName || 'Belirtilmedi')}${rep.topCategoryPct ? ' (%' + rep.topCategoryPct + ')' : ''}</td></tr>
    <tr><td>Etiket Dağılımı (Zorunlu / Planlı / Keyfi)</td><td>%${rep.essentialPct || 0} / %${rep.plannedPct || 0} / %${rep.discretionaryPct || 0}</td></tr>
    <tr><td>Kapanışta Sıradaki Ödemeler</td><td>${formatMoney(rep.upcomingTry || 0, state)}</td></tr>
    <tr><td>Sızıntı / Küçük Harcama Toplamı</td><td>${formatMoney(rep.smallLeakTotalTry || 0, state)}${rep.topLeakTitle ? ' (' + escapeHtml(rep.topLeakTitle) + ')' : ''}</td></tr>
  </table>
  <div class="foot">Denkva · Yerel Cihaz Raporu</div>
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
    const history = state.periodHistory || [];
    const lastRep = history[0] || null;
    const backupInfo =
      App.Backup && App.Backup.getBackupStatusInfo
        ? App.Backup.getBackupStatusInfo(state)
        : { level: 'empty', message: null };

    const reminderHtml = backupInfo.message
      ? `<div class="backup-reminder-strip status-${backupInfo.level}">
          <span>${backupInfo.level === 'good' ? '✓' : '💾'} ${escapeHtml(backupInfo.message)}</span>
          ${backupInfo.level === 'warning' ? '<button type="button" id="pc-quick-backup-btn" class="tag-reset-btn">Hemen Yedek Al</button>' : ''}
        </div>`
      : '';

    const historyHtml =
      history.length === 0
        ? App.UI.renderEmptyState({
            iconName: 'calendar',
            title: 'Henüz kapatılmış dönem yok',
            desc: 'Dönem bittiğinde karneni kaydedip yeni döneme temiz başlayabilirsin.',
            actionId: 'empty-close-period-btn',
            actionLabel: 'İlk Dönemi Kapat',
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
                return `
                  <button type="button" class="period-report-row clickable" data-open-report="${rep.id}">
                    <div class="period-report-top">
                      <strong>${escapeHtml(rep.label)}</strong>
                      <span class="period-open-cue">Kapanış: ${escapeHtml(formatDateTr(rep.closedAt))} · Detay / Yazdır ›</span>
                    </div>
                    <div class="period-report-metrics">
                      <span>Gelir: <strong style="color:var(--success);">${formatMoney(rep.receivedIncomeTry, state)}</strong>${incReal < 100 && rep.totalIncomeTry > 0 ? ` (%${incReal} alındı)` : ''}</span>
                      <span>Gider: <strong style="color:var(--danger);">${formatMoney(rep.paidTry, state)}</strong>${payReal < 100 && rep.totalExpensesTry > 0 ? ` (%${payReal} ödendi)` : ''}</span>
                      <span>Net: <strong style="color:${rep.netChangeTry >= 0 ? 'var(--success)' : 'var(--danger)'};">${rep.netChangeTry >= 0 ? '+' : ''}${formatMoney(rep.netChangeTry, state)}</strong></span>
                      ${rep.topCategoryName ? `<span>En yüksek: <strong>${escapeHtml(rep.topCategoryName)}</strong></span>` : ''}
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>`;

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">${renderIcon('calendar', 18)} Dönem Kapat & Arşiv Karneleri</h2>
          <p class="card-subtitle">Dönem kapanış karnesini arşivleyin, önceki dönemle kıyaslayın veya PDF olarak yazdırın.</p>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" id="open-wrapped-story-btn" class="btn btn-secondary btn-sm">
            ✨ Dönem Hikayeni İzle
          </button>
          <button type="button" id="open-period-close-btn" class="btn btn-primary btn-sm">
            Dönemi Kapat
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
        App.UI.showToast('JSON yedeği indirildi!');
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

    const html = `
      <div class="form-grid">
        <div class="hint-text">Kapanış Tarihi: <strong>${escapeHtml(formatDateTr(rep.closedAt))}</strong></div>
        <div class="period-preview-box">
          <div class="period-preview-row"><span>Alınan / Toplam Gelir</span><strong style="color:var(--success);">${formatMoney(rep.receivedIncomeTry, state)} / ${formatMoney(rep.totalIncomeTry, state)} (%${incReal})</strong></div>
          <div class="period-preview-row"><span>Ödenen / Toplam Gider</span><strong style="color:var(--danger);">${formatMoney(rep.paidTry, state)} / ${formatMoney(rep.totalExpensesTry || rep.paidTry, state)} (%${payReal})</strong></div>
          <div class="period-preview-row"><span>Kapanışta Sıradaki Ödemeler</span><strong>${formatMoney(rep.upcomingTry || 0, state)}</strong></div>
          <div class="period-preview-row"><span>En Çok Tutan Kategori</span><strong>${escapeHtml(rep.topCategoryName || 'Yok')}${rep.topCategoryPct ? ' (%' + rep.topCategoryPct + ')' : ''}</strong></div>
          <div class="period-preview-row"><span>Zorunlu / Planlı / Keyfi</span><strong>%${rep.essentialPct || 0} / %${rep.plannedPct || 0} / %${rep.discretionaryPct || 0}</strong></div>
          <div class="period-preview-row"><span>Sızıntı / Küçük Harcamalar</span><strong>${formatMoney(rep.smallLeakTotalTry || 0, state)}${rep.topLeakTitle ? ' · ' + escapeHtml(rep.topLeakTitle) : ''}</strong></div>
          <div class="period-preview-row"><span>Dönem Sonu Tampon</span><strong style="color:#0d9488;">${formatMoney(rep.bufferBalanceTry || 0, state)}</strong></div>
          <div class="period-preview-row" style="border-top:1px solid var(--border-subtle); padding-top:8px;">
            <span>Net Dönem Değişimi</span>
            <strong style="color:${rep.netChangeTry >= 0 ? 'var(--success)' : 'var(--danger)'};">
              ${rep.netChangeTry >= 0 ? '+' : ''}${formatMoney(rep.netChangeTry, state)}
            </strong>
          </div>
        </div>
        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="rep-print-btn" class="btn btn-secondary btn-sm">🖨 Yazdır / PDF</button>
          <button type="button" id="rep-detail-close" class="btn btn-primary btn-sm">Kapat</button>
        </div>
      </div>
    `;
    App.UI.openModal(rep.label + ' — Dönem Karnesi', html, (root, close) => {
      root.querySelector('#rep-detail-close').addEventListener('click', close);
      root.querySelector('#rep-print-btn').addEventListener('click', () => {
        printPeriodReport(rep, state);
      });
    });
  }

  function openClosePeriodModal(state) {
    const { escapeHtml, formatMoney } = App.Utils;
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
    const defaultLabel = new Intl.DateTimeFormat('tr-TR', {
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
        kind: 'Taksit bitti',
      });
    });
    finishingCardInst.forEach((ci) => {
      celebrations.push({
        title: `${ci.title} taksidi`,
        freedTry: Number(ci.monthlyAmountTry) || 0,
        kind: 'Kart taksidi bitti',
      });
    });
    clearedDebts.forEach((d) => {
      celebrations.push({
        title: d.title,
        freedTry: Number(d.monthlyPlannedTry) || 0,
        kind: 'Borç kapandı',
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
      App.UI.showToast('Dönem karnesi arşivlendi, yeni döneme geçildi!');
      close();
    }

    function renderStep(root, close) {
      const stepIndicator = `
        <div class="wiz-steps">
          <span class="wiz-step-pill ${wiz.step === 1 ? 'active' : 'done'}">1. Artan Nakit & Özet</span>
          <span class="wiz-step-pill ${wiz.step === 2 ? 'active' : ''}">2. Devir & Kutlama</span>
        </div>
      `;

      if (wiz.step === 1) {
        const surplusHtml =
          surplusTry > 0
            ? `<div class="wiz-surplus-box">
                <div style="font-weight:700; font-size:0.86rem; margin-bottom:6px;">
                  Artan Serbest Nakit: <span style="color:var(--success);">${formatMoney(surplusTry, state)}</span> — Nereye yönlendirelim?
                </div>
                <div class="wiz-radio-list">
                  <label class="wiz-radio-item">
                    <input type="radio" name="wiz-surplus" value="buffer" ${wiz.surplusAction === 'buffer' ? 'checked' : ''} />
                    <span>🐷 Tampon Kavanozu'na aktar</span>
                  </label>
                  ${
                    goals.length > 0
                      ? `<label class="wiz-radio-item has-select">
                          <input type="radio" name="wiz-surplus" value="goal" ${wiz.surplusAction === 'goal' ? 'checked' : ''} />
                          <span>🎯 Hedef Kavanozu'na aktar:</span>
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
                          <span>💳 Seçili Borca öde:</span>
                          <select id="wiz-debt-sel" class="select wiz-inline-sel">
                            ${activeDebts.map((d) => `<option value="${d.id}" ${d.id === wiz.surplusDebtId ? 'selected' : ''}>${escapeHtml(d.title)} (${formatMoney(d.remainingTry, state)})</option>`).join('')}
                          </select>
                        </label>`
                      : ''
                  }
                  <label class="wiz-radio-item">
                    <input type="radio" name="wiz-surplus" value="carry" ${wiz.surplusAction === 'carry' ? 'checked' : ''} />
                    <span>➡️ Yeni döneme nakit devret</span>
                  </label>
                </div>
              </div>`
            : `<div class="hint-text" style="padding:4px 0;">Bu dönemden artan serbest nakit yok; doğrudan devir listesine geçebilirsiniz.</div>`;

        root.innerHTML = `
          <div class="form-grid">
            ${stepIndicator}
            <div class="period-preview-box">
              <div class="period-preview-row"><span>Alınan / Toplam Gelir</span><strong style="color:var(--success);">${formatMoney(inc.receivedTry, state)} / ${formatMoney(inc.totalTry, state)} (%${incReal})</strong></div>
              <div class="period-preview-row"><span>Ödenen / Toplam Gider</span><strong style="color:var(--danger);">${formatMoney(pay.paidTry, state)} / ${formatMoney(totalExp, state)} (%${payReal})</strong></div>
              <div class="period-preview-row"><span>En Baskın / Etiket</span><strong>${escapeHtml(topCat ? topCat.name : 'Yok')} · %${totalExp > 0 ? Math.round((essentialTry / expBase) * 100) : 0}Z / %${totalExp > 0 ? Math.round((plannedTry / expBase) * 100) : 0}P / %${totalExp > 0 ? Math.round((keyfiTry / expBase) * 100) : 0}K</strong></div>
              <div class="period-preview-row" style="border-top:1px solid var(--border-subtle); padding-top:6px;">
                <span>Net Dönem Değişimi</span>
                <strong style="color:${netTry >= 0 ? 'var(--success)' : 'var(--danger)'};">${netTry >= 0 ? '+' : ''}${formatMoney(netTry, state)}</strong>
              </div>
            </div>

            <div class="field">
              <label for="pc-label">Kapanan Dönem Adı</label>
              <input id="pc-label" class="input" type="text" required value="${escapeHtml(wiz.label)}" />
            </div>

            ${surplusHtml}

            <div class="modal-actions" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
              <button type="button" id="wiz-cancel" class="btn btn-secondary btn-sm">İptal</button>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" id="wiz-quick-done" class="btn btn-secondary btn-sm" title="Varsayılan devirlerle hemen kapat">Hızlı Kapat</button>
                <button type="button" id="wiz-next" class="btn btn-primary btn-sm">Devir Listesi →</button>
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
                  🎉 <strong>Tebrikler, ${escapeHtml(c.title)} bitti</strong>${
                    c.freedTry > 0 ? ` — yeni dönemde aylık <strong>+${formatMoney(c.freedTry, state)}</strong> ferahladın!` : ' — yeni dönemden otomatik düşüldü!'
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
              <div class="item-meta" style="font-weight:700; margin-bottom:4px;">Yeni Döneme Taşınacak Abonelikler (${activeSubs.length})</div>
              ${activeSubs
                .map(
                  (s) => `
                <label class="wiz-check-row">
                  <input type="checkbox" data-wiz-sub="${s.id}" ${wiz.carrySubIds.includes(s.id) ? 'checked' : ''} />
                  <span>${escapeHtml(s.name)}</span>
                  <strong>${formatMoney(s.amountTry, state)}${s.billingCycle === 'yearly' ? '<span class="wiz-cycle-tag">(Yıllık)</span>' : ''}</strong>
                </label>
              `
                )
                .join('')}
            </div>`
          : '';

      const instCheckHtml =
        continuingInst.length > 0
          ? `<div class="wiz-check-group">
              <div class="item-meta" style="font-weight:700; margin-bottom:4px;">Devam Eden Sabit Gider & Taksitler (${continuingInst.length})</div>
              ${continuingInst
                .map(
                  (i) => `
                <label class="wiz-check-row">
                  <input type="checkbox" data-wiz-inst="${i.id}" ${wiz.carryInstIds.includes(i.id) ? 'checked' : ''} />
                  <span>${escapeHtml(i.title)} ${i.type === 'installment' ? `(Kalan: ${Math.max(0, (Number(i.remainingMonths) || 0) - 1)} ay)` : '(Sabit)'}</span>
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
              <div class="item-meta" style="font-weight:700; margin-bottom:4px;">Devam Eden Kredi Kartı Taksitleri (${continuingCardInst.length})</div>
              ${continuingCardInst
                .map((ci) => {
                  const card = App.Store.getAccountById ? App.Store.getAccountById(ci.accountId) : null;
                  const nextNum = Math.min(ci.installmentCount, (parseInt(ci.currentInstallment, 10) || 1) + 1);
                  return `
                    <label class="wiz-check-row">
                      <input type="checkbox" data-wiz-cc-inst="${ci.id}" ${wiz.carryCardInstIds.includes(ci.id) ? 'checked' : ''} />
                      <span>💳 ${escapeHtml(ci.title)}${card ? ` (${escapeHtml(card.name)})` : ''} · <strong>${nextNum}/${ci.installmentCount}</strong></span>
                      <strong>${formatMoney(ci.monthlyAmountTry, state)}/ay</strong>
                    </label>
                  `;
                })
                .join('')}
            </div>`
          : '';

      const recurringExpCheckHtml =
        recurringExpenses.length > 0
          ? `<div class="wiz-check-group">
              <div class="item-meta" style="font-weight:700; margin-bottom:4px;">Yeni Döneme Taşınacak Tekrarlayan Giderler (${recurringExpenses.length})</div>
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
              Yeni dönem için harcama listesini temizle
            </label>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
              <input id="pc-reset-pay" type="checkbox" ${wiz.resetPayments ? 'checked' : ''} />
              Devreden abonelik ve sabit giderleri "Sıradaki" yap
            </label>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
              <input id="pc-reset-inc" type="checkbox" ${wiz.resetIncomeStatus ? 'checked' : ''} />
              Gelirleri yeni dönem için "Bekleniyor" yap
            </label>
          </div>

          <div class="modal-actions" style="justify-content:space-between;">
            <button type="button" id="wiz-back" class="btn btn-secondary btn-sm">← Geri</button>
            <button type="button" id="wiz-finish" class="btn btn-primary btn-sm">✓ Karneyi Kaydet & Başlat</button>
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

    App.UI.openModal('Yeni Dönem Devir Sihirbazı', '<div id="wiz-root"></div>', (root, close) => {
      renderStep(root, close);
    });
  }

  App.Features = App.Features || {};
  App.Features.PeriodCloseModule = { renderPeriodCloseSection, openClosePeriodModal, printPeriodReport };
})(window);
