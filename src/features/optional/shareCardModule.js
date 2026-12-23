/* ==========================================================================
   MaaşAkışı - v2-C: Gizli / Oransal Özet Kartı (Tutarları Gizleyen Paylaşım Kartı)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const MODEL_NAMES = {
    '50_30_20': '50 / 30 / 20 Kuralı',
    pay_yourself_first: 'Önce Kendine Öde',
    zero_based: 'Sıfır Tabanlı Bütçe',
    daily_limit: 'Günlük Limit',
  };

  function openShareCardModal() {
    const state = App.Store.getState();
    const breakdown = App.Store.getBudgetBreakdown();
    const health = App.Store.getBudgetHealth();
    const { escapeHtml } = App.Utils;
    const { renderIcon } = App.Icons;

    const monthLabel = new Intl.DateTimeFormat('tr-TR', {
      month: 'long',
      year: 'numeric',
    }).format(new Date());

    const modelName = MODEL_NAMES[state.budgetModel] || '50 / 30 / 20 Kuralı';
    const spendPct = health.rawSpendPct || 0;
    const remPct = health.remainingPct || 0;
    const totalBase = Math.max(breakdown.receivedIncomeTry, breakdown.totalExpensesTry, 1);

    const topCats = breakdown.categoryFlows.slice(0, 5).map((c) => ({
      name: c.name,
      color: c.color,
      pct: Math.round((c.amountTry / totalBase) * 100),
    }));

    // Etiket oranları (tutarlar gizli, sadece %)
    const tagTotals = {};
    let totalTagged = 0;
    state.expenses.forEach((e) => {
      if (e.tagId && (Number(e.amountTry) || 0) > 0) {
        tagTotals[e.tagId] = (tagTotals[e.tagId] || 0) + (Number(e.amountTry) || 0);
        totalTagged += Number(e.amountTry) || 0;
      }
    });
    const tagShares = (state.tags || [])
      .map((t) => ({
        name: t.name,
        color: t.color,
        pct: totalTagged > 0 ? Math.round(((tagTotals[t.id] || 0) / totalTagged) * 100) : 0,
      }))
      .filter((t) => t.pct > 0)
      .sort((a, b) => b.pct - a.pct);

    const flowsHtml =
      topCats.length === 0
        ? `<div class="hint-text" style="text-align:center; padding:12px 0;">Henüz kategori verisi yok.</div>`
        : topCats
            .map(
              (c) => `
            <div class="share-flow-row">
              <div class="share-flow-label">
                <span class="chip-dot" style="background:${escapeHtml(c.color)};"></span>
                <span>${escapeHtml(c.name)}</span>
              </div>
              <div class="share-flow-bar-wrap">
                <div class="share-flow-bar" style="width:${Math.max(6, c.pct)}%; background:${escapeHtml(c.color)};"></div>
              </div>
              <strong class="share-flow-pct">%${c.pct}</strong>
            </div>
          `
            )
            .join('');

    const tagsHtml =
      tagShares.length > 0
        ? `<div class="share-tags-row">
            ${tagShares
              .map(
                (t) =>
                  `<span class="exp-tag-pill" style="background:${escapeHtml(t.color)}22; color:${escapeHtml(t.color)};">${escapeHtml(t.name)} %${t.pct}</span>`
              )
              .join('')}
          </div>`
        : '';

    const cardTheme = state.theme === 'dark' ? 'dark' : 'light';

    const html = `
      <div class="form-grid">
        <p class="hint-text" style="margin:0;">
          Tüm kişisel para tutarları gizlenmiştir. Ekran görüntüsü alabilir veya metin olarak kopyalayabilirsiniz.
        </p>

        <div id="share-card-preview" class="share-card-surface" data-card-theme="${cardTheme}">
          <div class="share-card-top">
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="share-brand-dot"></span>
              <strong>Denkva</strong>
              <span class="share-date-tag">${escapeHtml(monthLabel)}</span>
            </div>
            <span class="health-pill ${health.level}">${escapeHtml(health.badge)}</span>
          </div>

          <div class="share-big-ratios">
            <div>
              <span class="share-mini-label">Harcama Oranı</span>
              <div class="share-big-num">%${spendPct}</div>
            </div>
            <div style="text-align:right;">
              <span class="share-mini-label">Kalan Bütçe</span>
              <div class="share-big-num good">%${remPct}</div>
            </div>
          </div>

          <div class="pace-track" style="margin:8px 0 6px;">
            <div class="pace-fill status-${health.level}" style="width:${Math.min(100, spendPct)}%;"></div>
            ${
              health.cycleProgressPct > 0
                ? `<div class="pace-marker" style="left:${health.cycleProgressPct}%;"><span class="pace-marker-dot"></span></div>`
                : ''
            }
          </div>

          <div class="share-meta-strip">
            <span>Dönem İlerlemesi: <strong>%${health.cycleProgressPct}</strong></span>
            <span>Plan: <strong>${escapeHtml(modelName)}</strong></span>
          </div>

          <div class="divider"></div>

          <div class="share-flows">
            ${flowsHtml}
          </div>

          ${tagsHtml}

          <div class="share-card-footer">
            <span>Tutarlar gizlendi · Sadece oranlar</span>
            <span>denkva</span>
          </div>
        </div>

        <div class="modal-actions" style="justify-content:space-between; flex-wrap:wrap;">
          <button type="button" id="share-toggle-theme" class="btn btn-secondary btn-sm">
            Kart Temasını Değiştir
          </button>
          <div style="display:flex; gap:8px;">
            <button type="button" id="share-copy-text" class="btn btn-primary btn-sm">
              ${renderIcon('copy', 14)} Metin Kopyala
            </button>
            <button type="button" id="share-close-btn" class="btn btn-secondary btn-sm">Kapat</button>
          </div>
        </div>
      </div>
    `;

    App.UI.openModal('Gizli / Oransal Özet Kartı', html, (root, close) => {
      const cardEl = root.querySelector('#share-card-preview');

      root.querySelector('#share-close-btn').addEventListener('click', close);

      root.querySelector('#share-toggle-theme').addEventListener('click', () => {
        const cur = cardEl.getAttribute('data-card-theme');
        cardEl.setAttribute('data-card-theme', cur === 'dark' ? 'light' : 'dark');
      });

      root.querySelector('#share-copy-text').addEventListener('click', () => {
        const lines = [
          `📊 Denkva — ${monthLabel} (Oransal Özet)`,
          `Durum: ${health.badge} | Plan: ${modelName}`,
          `Harcama: %${spendPct} | Kalan: %${remPct} | Dönem: %${health.cycleProgressPct}`,
        ];
        if (topCats.length > 0) {
          lines.push('Dağılım: ' + topCats.map((c) => `${c.name} %${c.pct}`).join(', '));
        }
        if (tagShares.length > 0) {
          lines.push('Etiketler: ' + tagShares.map((t) => `${t.name} %${t.pct}`).join(', '));
        }
        const text = lines.join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard
            .writeText(text)
            .then(() => App.UI.showToast('Oransal özet metni kopyalandı!'))
            .catch(() => App.UI.showToast('Kopyalanamadı, ekran görüntüsü alabilirsiniz.'));
        } else {
          App.UI.showToast('Tarayıcı panoya erişemedi, ekran görüntüsü alabilirsiniz.');
        }
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.ShareCardModule = { openShareCardModal };
})(window);
