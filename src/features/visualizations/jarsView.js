/* ==========================================================================
   MaaşAkışı - Kavanoz / Cüzdan Görünümü Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderJars(container, state, breakdown, health) {
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p, fb) => (App.I18n ? App.I18n.t(k, p, fb) : fb);
    const trSuf = App.I18n && App.I18n.trNumberSuffix ? App.I18n.trNumberSuffix : () => "'i";
    const {
      receivedIncomeTry,
      expectedIncomeTry,
      totalExpensesTry,
      remainingTry,
      overspendTry,
      categoryFlows,
    } = breakdown;
    const h = health || App.Store.getBudgetHealth();

    if (receivedIncomeTry <= 0 && expectedIncomeTry <= 0 && totalExpensesTry <= 0) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>${escapeHtml(tt('viz.waitingData', null, 'Kavanoz görünümü için veri bekleniyor'))}</strong>
          <p>${escapeHtml(tt('viz.waitingDesc', null, 'Gelir ve harcama eklediğinizde kalan paranız ve her kategori için doluluk kavanozları burada oluşur.'))}</p>
        </div>
      `;
      return;
    }

    const remainingPct =
      receivedIncomeTry > 0
        ? Math.max(0, Math.min(100, Math.round((remainingTry / receivedIncomeTry) * 100)))
        : 0;

    const isOverspent = overspendTry > 0;
    const walletLevel = isOverspent ? 'danger' : h.level;
    const walletColor =
      walletLevel === 'danger' ? '#ef4444' : walletLevel === 'warning' ? '#f59e0b' : '#10b981';
    const walletSub = isOverspent
      ? tt('viz.jarWalletOver', { amount: formatMoney(overspendTry, state) }, `Alınan gelir ${formatMoney(overspendTry, state)} aşıldı`)
      : receivedIncomeTry > 0
      ? tt('viz.jarWalletSub', { badge: h.badge, pct: remainingPct, suf: trSuf(remainingPct, 'acc') }, `${h.badge} · Alınan gelirin %${remainingPct}${trSuf(remainingPct, 'acc')} elde`)
      : tt('viz.jarNoIncome', null, 'Henüz alınan gelir yok');

    // Dönem ilerlemesine göre cüzdanda kalması beklenen seviye çizgisi
    const expectedRemPct = Math.max(5, Math.min(95, 100 - (h.cycleProgressPct || 0)));
    const paceLineHtml =
      receivedIncomeTry > 0 && h.cycleProgressPct > 0
        ? `<div class="jar-pace-line" style="bottom:${expectedRemPct}%;"></div>`
        : '';

    const walletCardHtml = `
      <div class="jar-card featured status-${walletLevel}">
        ${
          walletLevel === 'danger'
            ? `<div class="jar-alert-ribbon danger">${escapeHtml(tt('viz.jarCritRibbon', null, 'Kritik Seviye / Aşım'))}</div>`
            : walletLevel === 'warning'
            ? `<div class="jar-alert-ribbon warn">${escapeHtml(tt('viz.jarWarnRibbon', null, 'Dikkat · Hızlı Azalıyor'))}</div>`
            : ''
        }
        <div class="jar-top-row">
          <span class="jar-cat-pill" style="background:${walletColor}20; color:${walletColor};">
            ${renderIcon('wallet', 14)}
            ${escapeHtml(tt('viz.jarWallet', null, 'Kalan Cüzdan'))}
          </span>
          <span class="jar-pct-badge" style="color:${walletColor};">
            ${isOverspent ? escapeHtml(tt('viz.jarOverspent', null, 'Aşım!')) : remainingPct + '%'}
          </span>
        </div>

        <div class="jar-vessel" aria-hidden="true">
          <div class="jar-lid"></div>
          <div class="jar-body">
            ${paceLineHtml}
            <div class="jar-liquid" style="height:${isOverspent ? 10 : remainingPct}%; background:${walletColor};"></div>
            <div class="jar-gloss"></div>
          </div>
        </div>

        <div class="jar-amount">${escapeHtml(formatMoney(remainingTry, state))}</div>
        <div class="jar-meta">${escapeHtml(walletSub)}</div>
      </div>
    `;

    const limitById =
      App.Hub && App.Hub.getCategoryLimitStatuses
        ? App.Hub.getCategoryLimitStatuses().byId
        : {};

    const categoryCardsHtml = categoryFlows
      .map((cat) => {
        const sharePct =
          receivedIncomeTry > 0
            ? Math.min(100, Math.round(cat.percentOfIncome))
            : Math.min(100, Math.round(cat.percentOfExpenses));
        const visualFill = Math.max(8, sharePct);
        const shareLabel =
          receivedIncomeTry > 0
            ? tt('viz.jarShareInc', { pct: Math.round(cat.percentOfIncome), suf: trSuf(Math.round(cat.percentOfIncome), 'acc'), count: cat.count }, `Alınan gelirin %${Math.round(cat.percentOfIncome)}'i · ${cat.count} kayıt`)
            : tt('viz.jarShareExp', { pct: Math.round(cat.percentOfExpenses), suf: trSuf(Math.round(cat.percentOfExpenses), 'acc'), count: cat.count }, `Giderlerin %${Math.round(cat.percentOfExpenses)}'i · ${cat.count} kayıt`);
        const alertClass = cat.alertLevel && cat.alertLevel !== 'normal' ? ' alert-' + cat.alertLevel : '';
        const alertPill =
          cat.alertLevel === 'danger'
            ? `<span class="mini-alert danger">${escapeHtml(tt('viz.critTag', null, 'Kritik'))}</span>`
            : cat.alertLevel === 'warning'
            ? `<span class="mini-alert warn">${escapeHtml(tt('viz.warnTag', null, 'Dikkat'))}</span>`
            : '';
        const lim = limitById[cat.id] || null;
        const limitBarHtml = lim
          ? `<div class="jar-limit-inline">
              <div class="cat-limit-bar-track sm">
                <span class="cat-limit-bar-fill status-${lim.status}" style="width:${lim.barPct}%;"></span>
              </div>
              <span class="cat-limit-inline-meta status-${lim.status}">
                ${escapeHtml(
                  lim.status === 'exceeded'
                    ? tt('overview.limitExceededLine', { over: formatMoney(lim.overTry, state) }, `Limit aşıldı · +${formatMoney(lim.overTry, state)}`)
                    : `${lim.pct}%`
                )}
              </span>
            </div>`
          : '';

        return `
          <div class="jar-card${alertClass}">
            ${
              cat.alertLevel === 'danger'
                ? `<div class="jar-alert-ribbon danger">${escapeHtml(tt('viz.critTag', null, 'Kritik'))} (45%+)</div>`
                : cat.alertLevel === 'warning'
                ? `<div class="jar-alert-ribbon warn">${escapeHtml(tt('viz.warnTag', null, 'Dikkat'))} (30%+)</div>`
                : ''
            }
            <div class="jar-top-row">
              <span class="jar-cat-pill" style="background:${escapeHtml(cat.color)}20; color:${escapeHtml(cat.color)};">
                ${renderIcon(cat.icon, 14)}
                ${escapeHtml(cat.name)}
              </span>
              <span class="jar-pct-badge">${alertPill || '%' + sharePct}</span>
            </div>

            <div class="jar-vessel" aria-hidden="true">
              <div class="jar-lid"></div>
              <div class="jar-body">
                ${cat.alertLevel && cat.alertLevel !== 'normal' ? '<div class="jar-threshold-line"></div>' : ''}
                <div class="jar-liquid" style="height:${visualFill}%; background:${escapeHtml(cat.color)};"></div>
                <div class="jar-gloss"></div>
              </div>
            </div>

            <div class="jar-amount">${escapeHtml(formatMoney(cat.amountTry, state))}</div>
            <div class="jar-meta">${escapeHtml(shareLabel)}</div>
            ${limitBarHtml}
          </div>
        `;
      })
      .join('');

    const bufferBalTry = Number(state.buffer && state.buffer.balanceTry) || 0;
    const bufferJarHtml =
      bufferBalTry > 0
        ? `
          <div class="jar-card featured" style="border-color:rgba(20,184,166,0.55); background:rgba(20,184,166,0.09);">
            <div class="jar-top-row">
              <span class="jar-cat-pill" style="background:rgba(20,184,166,0.2); color:#0d9488;">
                ${renderIcon('piggy-bank', 14)}
                ${escapeHtml(tt('overview.bufferJar', null, 'Tampon Kavanozu'))}
              </span>
              <span class="jar-pct-badge" style="color:#0d9488;">${escapeHtml(tt('viz.jarSafeBadge', null, 'Güvence'))}</span>
            </div>
            <div class="jar-vessel" aria-hidden="true">
              <div class="jar-lid"></div>
              <div class="jar-body">
                <div class="jar-liquid" style="height:${Math.min(100, Math.max(18, receivedIncomeTry > 0 ? Math.round((bufferBalTry / receivedIncomeTry) * 100) : 50))}%; background:#14b8a6;"></div>
                <div class="jar-gloss"></div>
              </div>
            </div>
            <div class="jar-amount">${escapeHtml(formatMoney(bufferBalTry, state))}</div>
            <div class="jar-meta">${escapeHtml(tt('viz.jarBufferSub', null, 'Kıt günler yedek fonu'))}</div>
          </div>
        `
        : '';

    const expectedBannerHtml =
      expectedIncomeTry > 0
        ? `<div class="hero-expected-note" style="margin:0 0 10px;">
            <span><strong>${escapeHtml(tt('viz.expectedExcluded', null, 'Beklenen (Fiili cüzdana dahil değil):'))}</strong></span>
            <strong>+${formatMoney(expectedIncomeTry, state)}</strong>
          </div>`
        : '';

    container.innerHTML = `
      ${expectedBannerHtml}
      ${
        receivedIncomeTry > 0
          ? `<div class="jar-legend-note">
              ${tt('viz.jarExpectedNote', { pct: expectedRemPct }, '')}
            </div>`
          : ''
      }
      <div class="jars-grid">
        ${walletCardHtml}
        ${bufferJarHtml}
        ${categoryCardsHtml}
      </div>
    `;
  }

  App.Features = App.Features || {};
  App.Features.JarsView = { renderJars };
})(window);
