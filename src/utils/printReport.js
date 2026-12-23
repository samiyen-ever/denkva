/* ==========================================================================
   MaaşAkışı v2 — Profesyonel A4 Yazdırma / PDF Dönem Karnesi
   Koyu tema aktifken bile jilet gibi Sade Kağıt (A4) yönetici özeti üretir.
   👁️ Gizlilik Modu açıksa tüm tutarlar tutarlı biçimde maskelenir.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function ensurePrintSheetEl() {
    let el = document.getElementById('print-report-sheet');
    if (!el && document.body) {
      el = document.createElement('div');
      el.id = 'print-report-sheet';
      el.className = 'print-report-sheet';
      el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(el);
    }
    return el;
  }

  function buildExecutiveReportHtml(archivedRep) {
    const snap = App.Hub ? App.Hub.getSnapshot() : null;
    if (!snap) return '';
    const state = snap.state;
    const { escapeHtml, formatMoney, formatDateTr } = App.Utils;
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const isPriv = Boolean(App.Utils.isPrivacyMode && App.Utils.isPrivacyMode());
    const createdLabel = new Intl.DateTimeFormat('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());

    const isArchive = Boolean(archivedRep);
    const periodName = isArchive
      ? archivedRep.label || 'Arşiv Dönemi'
      : new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(new Date());

    const incomeTotalTry = isArchive
      ? Number(archivedRep.totalIncomeTry || archivedRep.receivedIncomeTry) || 0
      : Number(snap.incomeTotals.totalTry) || 0;
    const incomeReceivedTry = isArchive
      ? Number(archivedRep.receivedIncomeTry) || 0
      : Number(snap.incomeTotals.receivedTry) || 0;
    const expenseTotalTry = isArchive
      ? Number(archivedRep.totalExpensesTry || archivedRep.paidTry) || 0
      : Number(App.Store.getTotalExpensesTry ? App.Store.getTotalExpensesTry() : snap.payments.paidTry + snap.payments.upcomingTry) || 0;
    const expensePaidTry = isArchive
      ? Number(archivedRep.paidTry) || 0
      : Number(snap.payments.paidTry) || 0;

    const netSavingsTry = isArchive
      ? Number(archivedRep.netChangeTry) || incomeReceivedTry - expensePaidTry
      : incomeReceivedTry - expensePaidTry;
    const savingsRatePct =
      incomeReceivedTry > 0 ? Math.round((netSavingsTry / incomeReceivedTry) * 100) : 0;

    const nwSummary = snap.netWorthSummary || { netWorthTry: 0 };
    const kpi4MainTry = isArchive
      ? archivedRep.netWorthTry != null
        ? Number(archivedRep.netWorthTry)
        : Number(archivedRep.bufferBalanceTry) || 0
      : Number(nwSummary.netWorthTry) || 0;
    const kpi4Label = isArchive
      ? archivedRep.netWorthTry != null
        ? 'Dönem Sonu Net Servet'
        : 'Dönem Sonu Tampon'
      : 'Net Servet';
    const kpi4Sub = isArchive
      ? `Tampon: ${formatMoney(archivedRep.bufferBalanceTry || 0, state)}`
      : `Kalan nakit: ${formatMoney(snap.payments.freeCashAfterUpcomingTry, state)}`;

    // Kategori Dağılımı (yatay CSS çubukları)
    let catRows = [];
    if (isArchive && archivedRep.categoryTotalsTry && typeof archivedRep.categoryTotalsTry === 'object') {
      const entries = Object.keys(archivedRep.categoryTotalsTry)
        .map((name) => ({ name, amountTry: Number(archivedRep.categoryTotalsTry[name]) || 0 }))
        .filter((r) => r.amountTry > 0)
        .sort((a, b) => b.amountTry - a.amountTry);
      const sum = entries.reduce((s, r) => s + r.amountTry, 0) || 1;
      catRows = entries.slice(0, 8).map((r) => ({
        name: r.name,
        amountTry: r.amountTry,
        pct: Math.round((r.amountTry / sum) * 100),
        color: '#2563eb',
      }));
    } else if (snap.breakdown && Array.isArray(snap.breakdown.categoryFlows)) {
      const sum = snap.breakdown.categoryFlows.reduce((s, c) => s + (Number(c.amountTry) || 0), 0) || 1;
      catRows = snap.breakdown.categoryFlows
        .filter((c) => (Number(c.amountTry) || 0) > 0)
        .slice(0, 8)
        .map((c) => ({
          name: c.name,
          amountTry: Number(c.amountTry) || 0,
          pct: Math.round(((Number(c.amountTry) || 0) / sum) * 100),
          color: c.color || '#2563eb',
        }));
    }
    const maxCatPct = catRows.length > 0 ? Math.max(...catRows.map((c) => c.pct), 1) : 1;

    const categorySectionHtml =
      catRows.length > 0
        ? `<section class="pr-section">
            <h2 class="pr-sec-title">Kategori Dağılımı</h2>
            <div class="pr-bars">
              ${catRows
                .map(
                  (c) => `
                <div class="pr-bar-row">
                  <div class="pr-bar-meta">
                    <span class="pr-bar-name">${escapeHtml(c.name)}</span>
                    <span class="pr-bar-val">${formatMoney(c.amountTry, state)} <em>(%${isPriv ? '••' : c.pct})</em></span>
                  </div>
                  <div class="pr-bar-track">
                    <span class="pr-bar-fill" style="width:${Math.max(4, Math.round((c.pct / maxCatPct) * 100))}%; background:${escapeHtml(c.color)};"></span>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </section>`
        : '';

    // En büyük giderler ve aktif abonelikler (aktif dönem veya arşiv detayı)
    let detailsGridHtml = '';
    if (!isArchive) {
      const topExpenses = (state.expenses || [])
        .slice()
        .sort((a, b) => (Number(b.amountTry) || 0) - (Number(a.amountTry) || 0))
        .slice(0, 8);
      const activeSubs = (state.subscriptions || []).filter((s) => s.active);

      const expRowsHtml =
        topExpenses.length > 0
          ? `<table class="pr-table">
              <thead><tr><th>Gider</th><th>Tarih</th><th class="num">Tutar</th></tr></thead>
              <tbody>
                ${topExpenses
                  .map(
                    (e) => `
                  <tr>
                    <td>${escapeHtml(e.title)}${e.installmentCount > 1 ? ` <span class="pr-tag">${e.installmentNumber}/${e.installmentCount}</span>` : ''}</td>
                    <td class="muted">${escapeHtml(formatDateTr(e.date))}</td>
                    <td class="num">${formatMoney(e.amountTry, state)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>`
          : '<p class="pr-empty">Bu dönemde gider kaydı bulunmuyor.</p>';

      const subRowsHtml =
        activeSubs.length > 0
          ? `<table class="pr-table">
              <thead><tr><th>Abonelik</th><th>Döngü</th><th class="num">Tutar</th></tr></thead>
              <tbody>
                ${activeSubs
                  .slice(0, 10)
                  .map(
                    (s) => `
                  <tr>
                    <td>${escapeHtml(s.name)}</td>
                    <td class="muted">${s.billingCycle === 'yearly' ? 'Yıllık' : 'Aylık'}</td>
                    <td class="num">${formatMoney(s.amountTry, state)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>`
          : '<p class="pr-empty">Aktif abonelik bulunmuyor.</p>';

      detailsGridHtml = `
        <div class="pr-two-col">
          <section class="pr-section">
            <h2 class="pr-sec-title">En Büyük Giderler</h2>
            ${expRowsHtml}
          </section>
          <section class="pr-section">
            <h2 class="pr-sec-title">Aktif Abonelikler</h2>
            ${subRowsHtml}
          </section>
        </div>
      `;
    } else {
      detailsGridHtml = `
        <section class="pr-section">
          <h2 class="pr-sec-title">Dönem Özeti & Etiket Dengesi</h2>
          <table class="pr-table">
            <tbody>
              <tr><td>En Çok Tutan Kategori</td><td class="num">${escapeHtml(archivedRep.topCategoryName || 'Yok')}${archivedRep.topCategoryPct ? ` (%${isPriv ? '••' : archivedRep.topCategoryPct})` : ''}</td></tr>
              <tr><td>Zorunlu / Planlı / Keyfi Oranı</td><td class="num">%${isPriv ? '••' : archivedRep.essentialPct || 0} / %${isPriv ? '••' : archivedRep.plannedPct || 0} / %${isPriv ? '••' : archivedRep.discretionaryPct || 0}</td></tr>
              <tr><td>Kapanışta Sıradaki Ödemeler</td><td class="num">${formatMoney(archivedRep.upcomingTry || 0, state)}</td></tr>
              <tr><td>Küçük Harcama / Sızıntı Toplamı</td><td class="num">${formatMoney(archivedRep.smallLeakTotalTry || 0, state)}${archivedRep.topLeakTitle ? ` (${escapeHtml(archivedRep.topLeakTitle)})` : ''}</td></tr>
              <tr><td>Kapanış Tarihi</td><td class="num">${escapeHtml(formatDateTr(archivedRep.closedAt))}</td></tr>
            </tbody>
          </table>
        </section>
      `;
    }

    // Aktif Borçlar & Kredi Kartı Taksit Özeti (varsa)
    const activeDebts = (state.debts || []).filter((d) => (Number(d.remainingTry) || 0) > 0);
    const cardInstList = Array.isArray(state.cardInstallments) ? state.cardInstallments : [];
    let debtAndCardHtml = '';
    if (!isArchive && (activeDebts.length > 0 || cardInstList.length > 0)) {
      const debtBlock =
        activeDebts.length > 0
          ? `<section class="pr-section">
              <h2 class="pr-sec-title">Aktif Borçlar</h2>
              <table class="pr-table">
                <thead><tr><th>Borç</th><th class="num">Aylık</th><th class="num">Kalan</th></tr></thead>
                <tbody>
                  ${activeDebts
                    .map(
                      (d) => `
                    <tr>
                      <td>${escapeHtml(d.title)}</td>
                      <td class="num muted">${formatMoney(d.monthlyPlannedTry || 0, state)}</td>
                      <td class="num">${formatMoney(d.remainingTry, state)}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </section>`
          : '';

      const ccInstBlock =
        cardInstList.length > 0
          ? `<section class="pr-section">
              <h2 class="pr-sec-title">Kredi Kartı Taksitleri</h2>
              <table class="pr-table">
                <thead><tr><th>Alışveriş</th><th>İlerleme</th><th class="num">Aylık</th><th class="num">Kalan Bloke</th></tr></thead>
                <tbody>
                  ${cardInstList
                    .map((ci) => {
                      const card = App.Store.getAccountById ? App.Store.getAccountById(ci.accountId) : null;
                      const fut = App.Store.getCardInstallmentFutureBlockedTry
                        ? App.Store.getCardInstallmentFutureBlockedTry(ci, state.expenses)
                        : 0;
                      return `
                        <tr>
                          <td>${escapeHtml(ci.title)}${card ? ` <span class="muted">(${escapeHtml(card.name)})</span>` : ''}</td>
                          <td class="muted">${ci.currentInstallment}/${ci.installmentCount}</td>
                          <td class="num">${formatMoney(ci.monthlyAmountTry, state)}</td>
                          <td class="num">${formatMoney(fut, state)}</td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </section>`
          : '';

      debtAndCardHtml =
        activeDebts.length > 0 && cardInstList.length > 0
          ? `<div class="pr-two-col">${debtBlock}${ccInstBlock}</div>`
          : debtBlock || ccInstBlock;
    }

    return `
      <article class="pr-page">
        <header class="pr-header">
          <div>
            <div class="pr-brand">Denkva <span>Yönetici Özeti</span></div>
            <h1 class="pr-title">${escapeHtml(periodName)} — Dönem Karnesi</h1>
          </div>
          <div class="pr-meta">
            <div>Oluşturulma: ${escapeHtml(createdLabel)}</div>
            <div>Para birimi: ${escapeHtml(curr.label)}${isPriv ? ' · <strong class="pr-mask-pill">Gizlilik Modu: Maskeli</strong>' : ''}</div>
          </div>
        </header>

        <section class="pr-kpi-grid" aria-label="Özet göstergeler">
          <div class="pr-kpi-box">
            <span class="pr-kpi-lbl">Toplam Gelir</span>
            <strong class="pr-kpi-val is-income">${formatMoney(incomeTotalTry, state)}</strong>
            <span class="pr-kpi-sub">Alınan: ${formatMoney(incomeReceivedTry, state)}</span>
          </div>
          <div class="pr-kpi-box">
            <span class="pr-kpi-lbl">Toplam Gider</span>
            <strong class="pr-kpi-val is-expense">${formatMoney(expenseTotalTry, state)}</strong>
            <span class="pr-kpi-sub">Ödenen: ${formatMoney(expensePaidTry, state)}</span>
          </div>
          <div class="pr-kpi-box">
            <span class="pr-kpi-lbl">Net Tasarruf & Oran</span>
            <strong class="pr-kpi-val ${netSavingsTry >= 0 ? 'is-income' : 'is-expense'}">${netSavingsTry >= 0 ? '+' : ''}${formatMoney(netSavingsTry, state)}</strong>
            <span class="pr-kpi-sub">Tasarruf oranı: ${isPriv ? '••%' : `%${savingsRatePct}`}</span>
          </div>
          <div class="pr-kpi-box">
            <span class="pr-kpi-lbl">${escapeHtml(kpi4Label)}</span>
            <strong class="pr-kpi-val">${formatMoney(kpi4MainTry, state)}</strong>
            <span class="pr-kpi-sub">${escapeHtml(kpi4Sub)}</span>
          </div>
        </section>

        ${categorySectionHtml}
        ${detailsGridHtml}
        ${debtAndCardHtml}

        <footer class="pr-footer">
          <span>🔒 Bu rapor yalnızca yerel cihazınızdaki verilerden üretilmiştir · Hiçbir sunucuya gönderilmez.</span>
          <span>Denkva v2</span>
        </footer>
      </article>
    `;
  }

  function mountReportIntoPrintSheet(archivedRep) {
    const sheet = ensurePrintSheetEl();
    if (!sheet) return null;
    sheet.innerHTML = buildExecutiveReportHtml(archivedRep || null);
    return sheet;
  }

  function printActivePeriodReport() {
    mountReportIntoPrintSheet(null);
    if (typeof global.print === 'function') {
      global.print();
    }
  }

  function printArchivedPeriodReport(rep) {
    mountReportIntoPrintSheet(rep || null);
    if (typeof global.print === 'function') {
      global.print();
    }
  }

  function initPrintListener() {
    if (typeof global.addEventListener !== 'function') return;
    global.addEventListener('beforeprint', () => {
      const sheet = document.getElementById('print-report-sheet');
      if (!sheet || !sheet.innerHTML.trim()) {
        mountReportIntoPrintSheet(null);
      }
    });
  }

  App.PrintReport = {
    buildExecutiveReportHtml,
    mountReportIntoPrintSheet,
    printActivePeriodReport,
    printArchivedPeriodReport,
    initPrintListener,
  };
})(window);
