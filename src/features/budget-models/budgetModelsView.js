/* ==========================================================================
   MaaşAkışı - Para Tutma ve Tutarlılık Plan Modelleri Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const MODELS = [
    {
      id: '50_30_20',
      title: '50 / 30 / 20 Kuralı',
      shortDesc: '%50 ihtiyaç, %30 istek, %20 birikim dengesi',
      summary: 'Gelirini %50 temel ihtiyaçlar, %30 keyfi istekler ve %20 birikim olarak üç net parçaya bölen dengeli başlangıç modeli.',
      videoSrc: './assets/videos/model-50-30-20.mp4',
      posterSrc: './assets/videos/model-50-30-20-poster.jpg',
    },
    {
      id: 'pay_yourself_first',
      title: 'Önce Kendine Öde',
      shortDesc: 'Gelir gelir gelmez önce birikimi ayır',
      summary: 'Maaş yattığı gün daha harcama yapmadan hedeflediğin birikimi ayrı bir hesaba aktarıp kalanı rahatça harcama yöntemi.',
      videoSrc: './assets/videos/model-pay-yourself-first.mp4',
      posterSrc: './assets/videos/model-pay-yourself-first-poster.jpg',
    },
    {
      id: 'zero_based',
      title: 'Sıfır Tabanlı Bütçe',
      shortDesc: 'Gelirin her kuruşuna bir görev ata',
      summary: 'Ay başında gelirinin her kuruşuna önceden bir görev vererek atanmamış bakiyeyi tam sıfıra indiren tam kontrol sistemi.',
      videoSrc: './assets/videos/model-zero-based.mp4',
      posterSrc: './assets/videos/model-zero-based-poster.jpg',
    },
    {
      id: 'daily_limit',
      title: 'Günlük Harcama Limiti',
      shortDesc: 'Maaş gününe kalan güne göre günlük bütçe',
      summary: 'Sabit giderler ve birikim çıktıktan sonra kalan tutarı maaş gününe bölerek tek bir günlük limite odaklanan pratik yöntem.',
      videoSrc: './assets/videos/model-daily-limit.mp4',
      posterSrc: './assets/videos/model-daily-limit-poster.jpg',
    },
  ];

  function openModelVideoModal(model) {
    if (!model) return;
    const state = App.Store.getState();
    const isSelected = (state.budgetModel || '50_30_20') === model.id;
    const { escapeHtml } = App.Utils;

    const html = `
      <div class="model-video-modal-body">
        <div class="model-video-shell">
          <video
            id="model-explainer-video"
            class="model-video-player"
            controls
            playsinline
            preload="none"
            poster="${escapeHtml(model.posterSrc)}"
          >
            <source src="${escapeHtml(model.videoSrc)}" type="video/mp4" />
            Tarayıcınız video oynatmayı desteklemiyor.
          </video>
        </div>
        <p class="model-video-summary">${escapeHtml(model.summary)}</p>
        <div class="modal-actions" style="justify-content:space-between; margin-top:12px;">
          <button type="button" id="mv-close-btn" class="btn btn-secondary">Kapat</button>
          <button type="button" id="mv-select-btn" class="btn btn-primary" ${isSelected ? 'disabled' : ''}>
            ${isSelected ? '✓ Şu An Seçili Model' : '✓ Bu Modeli Seç'}
          </button>
        </div>
      </div>
    `;

    let mountedVideo = null;
    function stopAndResetVideo() {
      if (mountedVideo) {
        try {
          mountedVideo.pause();
          mountedVideo.currentTime = 0;
        } catch (e) {
          // ignore
        }
      }
    }

    App.UI.openModal(
      `▶ ${model.title} — 30 sn Anlatım`,
      html,
      (root, close) => {
        mountedVideo = root.querySelector('#model-explainer-video');
        const closeBtn = root.querySelector('#mv-close-btn');
        const selectBtn = root.querySelector('#mv-select-btn');

        if (closeBtn) {
          closeBtn.addEventListener('click', () => {
            stopAndResetVideo();
            close();
          });
        }
        if (selectBtn && !isSelected) {
          selectBtn.addEventListener('click', () => {
            stopAndResetVideo();
            App.Store.setBudgetModel(model.id);
            close();
            App.UI.showToast(`${model.title} aktif plan modeli olarak seçildi.`);
          });
        }
      },
      {
        wide: true,
        onClose: stopAndResetVideo,
      }
    );
  }

  function renderPlanRow(label, actualTry, targetTry, color, state, invertGood) {
    const { escapeHtml, formatMoney } = App.Utils;
    const pct = targetTry > 0 ? Math.min(100, Math.round((actualTry / targetTry) * 100)) : 0;
    const diffTry = actualTry - targetTry;

    let statusText = 'Hedefe Uygun';
    let statusClass = 'good';
    if (invertGood) {
      // Birikim gibi yüksek olması iyi olan kalemler
      if (actualTry >= targetTry) {
        statusText = 'Hedef Tuttu';
        statusClass = 'good';
      } else if (actualTry >= targetTry * 0.6) {
        statusText = 'Hedefe Yakın';
        statusClass = 'warn';
      } else {
        statusText = 'Hedefin Altında';
        statusClass = 'bad';
      }
    } else {
      // Harcama gibi düşük kalması iyi olan kalemler
      if (actualTry > targetTry) {
        statusText = 'Limit Aşıldı';
        statusClass = 'bad';
      } else if (actualTry >= targetTry * 0.85) {
        statusText = 'Sınıra Yakın';
        statusClass = 'warn';
      }
    }

    const diffText =
      diffTry === 0
        ? 'Tam hedefte'
        : diffTry > 0
        ? `+${formatMoney(diffTry, state)} fark`
        : `${formatMoney(Math.abs(diffTry), state)} boşluk`;

    return `
      <div class="plan-metric-card">
        <div class="plan-metric-top">
          <strong>${escapeHtml(label)}</strong>
          <span class="plan-status ${statusClass}">${statusText}</span>
        </div>
        <div class="plan-metric-nums">
          <span>Mevcut: <strong>${formatMoney(actualTry, state)}</strong></span>
          <span>Hedef: <strong>${formatMoney(targetTry, state)}</strong></span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%; background:${escapeHtml(color)};"></div>
        </div>
        <div class="plan-metric-foot">
          <span>%${pct} doluluk</span>
          <span>${escapeHtml(diffText)}</span>
        </div>
      </div>
    `;
  }

  function renderModelDetails(modelId, state, breakdown) {
    const { escapeHtml, formatMoney, getPaydayCountdown } = App.Utils;
    const {
      receivedIncomeTry,
      expectedIncomeTry,
      totalExpensesTry,
      activeSubsTry,
      remainingTry,
    } = breakdown;
    const totalIncomeTry = receivedIncomeTry;

    if (totalIncomeTry <= 0) {
      return `
        <div class="empty-state">
          <strong>${expectedIncomeTry > 0 ? 'Alınan gelir henüz yok (Beklenen: ' + formatMoney(expectedIncomeTry, state) + ')' : 'Plan analizi için önce gelirinizi girin'}</strong>
          <p>Geliriniz "Alındı" olarak işaretlendiğinde seçtiğiniz planın fiili hedefleri otomatik hesaplanır.</p>
        </div>
      `;
    }

    const expectedBanner =
      expectedIncomeTry > 0
        ? `<div class="hero-expected-note" style="margin:0 0 12px;">
            <span>⏳ <strong>Beklenen Gelir (Fiili plana dahil değil):</strong></span>
            <strong>+${formatMoney(expectedIncomeTry, state)}</strong>
          </div>`
        : '';

    // Kategori bazlı İhtiyaç / Birikim / İstek sınıflandırması
    let needsTry = 0;
    let savingsCatTry = 0;
    let wantsTry = activeSubsTry || 0;

    state.expenses.forEach((exp) => {
      const amt = Number(exp.amountTry) || 0;
      if (App.Defaults.NEED_CATEGORY_IDS.includes(exp.categoryId)) {
        needsTry += amt;
      } else if (App.Defaults.SAVING_CATEGORY_IDS.includes(exp.categoryId)) {
        savingsCatTry += amt;
      } else {
        wantsTry += amt;
      }
    });

    const totalSavingsPowerTry = savingsCatTry + remainingTry;

    if (modelId === '50_30_20') {
      const needTarget = totalIncomeTry * 0.5;
      const wantTarget = totalIncomeTry * 0.3;
      const saveTarget = totalIncomeTry * 0.2;

      return `
        ${expectedBanner}
        <p class="plan-intro">
          Gelirinizin <strong>%50'si temel ihtiyaçlara</strong> (kira, market, fatura, ulaşım, sağlık), <strong>%30'u isteklere ve aboneliklere</strong>, <strong>%20'si ise birikim ve kalan bütçeye</strong> ayrılır.
        </p>
        <div class="plan-metrics-stack">
          ${renderPlanRow('Temel İhtiyaçlar (%50)', needsTry, needTarget, '#4f46e5', state, false)}
          ${renderPlanRow('İstekler & Abonelikler (%30)', wantsTry, wantTarget, '#f59e0b', state, false)}
          ${renderPlanRow('Birikim & Kalan Bütçe (%20)', totalSavingsPowerTry, saveTarget, '#10b981', state, true)}
        </div>
      `;
    }

    if (modelId === 'pay_yourself_first') {
      const pct = state.savingsTargetPct || 20;
      const saveTarget = totalIncomeTry * (pct / 100);
      const spendPoolTarget = totalIncomeTry - saveTarget;
      const nonSavingsSpent = Math.max(0, totalExpensesTry - savingsCatTry);

      return `
        ${expectedBanner}
        <p class="plan-intro">
          Maaş yattığı anda önce belirlediğiniz <strong>%${pct} birikim payını</strong> kenara ayırırsınız; kalan <strong>%${100 - pct}</strong> tutarı gönül rahatlığıyla harcayabilirsiniz.
        </p>
        <div class="plan-slider-box">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; font-size:0.86rem;">
            <label for="savings-pct-slider" style="font-weight:700;">Hedef Birikim Oranı</label>
            <strong style="color:var(--accent-600);">%${pct} (${formatMoney(saveTarget, state)})</strong>
          </div>
          <input id="savings-pct-slider" type="range" min="5" max="50" step="5" value="${pct}" style="width:100%;" />
        </div>
        <div class="plan-metrics-stack">
          ${renderPlanRow(`Önce Kendine Öde — Birikim (%${pct})`, totalSavingsPowerTry, saveTarget, '#10b981', state, true)}
          ${renderPlanRow(`Serbest Harcama Havuzu (%${100 - pct})`, nonSavingsSpent, spendPoolTarget, '#3b82f6', state, false)}
        </div>
      `;
    }

    if (modelId === 'zero_based') {
      const assignedTry = totalExpensesTry;
      const unassignedTry = totalIncomeTry - assignedTry;
      const assignedPct = Math.min(100, Math.round((assignedTry / totalIncomeTry) * 100));

      let summaryMsg = '';
      if (unassignedTry > 0) {
        summaryMsg = `Henüz görev atanmamış <strong>${formatMoney(unassignedTry, state)}</strong> var. Bu tutarı birikim kategorisine veya harcama kalemlerine dağıtarak sıfırlayabilirsiniz.`;
      } else if (unassignedTry === 0) {
        summaryMsg = 'Harika! Gelirinizin tamamı planlanmış ve tam 0 dengesine ulaşılmış.';
      } else {
        summaryMsg = `Gelirinizden <strong>${formatMoney(Math.abs(unassignedTry), state)}</strong> fazla planlama/harcama görünüyor. Bazı kalemleri azaltmanız gerekir.`;
      }

      return `
        ${expectedBanner}
        <p class="plan-intro">
          Sıfır Tabanlı Bütçe'de gelirinizin her kuruşu (gider, abonelik veya birikim olarak) bir yere atanır; amaç <strong>Atanmamış Tutar = 0</strong> dengesidir.
        </p>
        <div class="kpi-grid" style="margin-bottom:14px;">
          <div class="kpi-card">
            <div class="kpi-label">Planlanan / Atanan</div>
            <div class="kpi-value" style="font-size:1.2rem;">${formatMoney(assignedTry, state)}</div>
            <div class="kpi-meta">Gelirin %${assignedPct}'i</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Atanmamış Bakiye</div>
            <div class="kpi-value" style="font-size:1.2rem; color:${unassignedTry < 0 ? 'var(--danger)' : unassignedTry === 0 ? 'var(--success)' : 'var(--accent-600)'};">
              ${formatMoney(unassignedTry, state)}
            </div>
            <div class="kpi-meta">${unassignedTry === 0 ? 'Tam dengede' : unassignedTry > 0 ? 'Görev bekliyor' : 'Bütçe aşımı'}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Aktif Kalem Sayısı</div>
            <div class="kpi-value" style="font-size:1.2rem;">${breakdown.categoryFlows.length}</div>
            <div class="kpi-meta">Kategori + abonelik grubu</div>
          </div>
        </div>
        <div class="plan-callout">${summaryMsg}</div>
      `;
    }

    // daily_limit
    const paydayInfo = getPaydayCountdown(state.payday);
    const daysRemaining = Math.max(1, paydayInfo.daysLeft === 0 ? 30 : paydayInfo.daysLeft);
    const dailySafeTry = remainingTry / daysRemaining;
    const weeklySafeTry = dailySafeTry * Math.min(7, daysRemaining);
    const idealDailyTry = totalIncomeTry / 30;
    const paceOk = dailySafeTry >= idealDailyTry * 0.5;

    return `
      ${expectedBanner}
      <p class="plan-intro">
        Seçili maaş gününüze (<strong>ayın ${state.payday}. günü</strong>) göre kalan bütçenizi günlere bölerek bugün güvenle ne kadar harcayabileceğinizi gösterir.
      </p>
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-card highlight">
          <div class="kpi-label">Bugünkü Güvenli Limit</div>
          <div class="kpi-value">${formatMoney(dailySafeTry, state)}</div>
          <div class="kpi-meta">Günlük ortalama limit</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Haftalık Limit</div>
          <div class="kpi-value" style="font-size:1.25rem;">${formatMoney(weeklySafeTry, state)}</div>
          <div class="kpi-meta">Önümüzdeki ${Math.min(7, daysRemaining)} gün için</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Maaşa Kalan Süre</div>
          <div class="kpi-value" style="font-size:1.25rem;">${daysRemaining} gün</div>
          <div class="kpi-meta">Sonraki maaş: ${escapeHtml(paydayInfo.dateLabel)}</div>
        </div>
      </div>
      <div class="plan-callout">
        ${
          remainingTry <= 0
            ? 'Kalan bütçeniz tükenmiş görünüyor. Maaş gününe kadar yeni harcama yapmamanız önerilir.'
            : paceOk
            ? `Temponuz dengeli! Maaş gününe kadar günde ortalama <strong>${formatMoney(dailySafeTry, state)}</strong> harcayarak ayı rahatça kapatabilirsiniz.`
            : `Dikkat: Günlük limitiniz aylık ortalamanın (%50) altına düştü. Önümüzdeki ${daysRemaining} gün boyunca günde <strong>${formatMoney(dailySafeTry, state)}</strong> altında kalmaya çalışın.`
        }
      </div>
    `;
  }

  function renderPlanGuide(modelId, state, breakdown) {
    const { escapeHtml, formatMoney } = App.Utils;
    const totalIncomeTry = breakdown.receivedIncomeTry;

    // Kategori bazlı İhtiyaç / Birikim / İstek tutarları
    let needsTry = 0;
    let savingsCatTry = 0;
    let wantsTry = breakdown.activeSubsTry || 0;
    state.expenses.forEach((exp) => {
      const amt = Number(exp.amountTry) || 0;
      if (App.Defaults.NEED_CATEGORY_IDS.includes(exp.categoryId)) needsTry += amt;
      else if (App.Defaults.SAVING_CATEGORY_IDS.includes(exp.categoryId)) savingsCatTry += amt;
      else wantsTry += amt;
    });
    const totalSavingsPowerTry = savingsCatTry + breakdown.remainingTry;

    if (modelId === '50_30_20') {
      const nT = totalIncomeTry * 0.5;
      const wT = totalIncomeTry * 0.3;
      const sT = totalIncomeTry * 0.2;
      const nPct = totalIncomeTry > 0 ? Math.min(100, Math.round((needsTry / totalIncomeTry) * 100)) : 50;
      const wPct = totalIncomeTry > 0 ? Math.min(100, Math.round((wantsTry / totalIncomeTry) * 100)) : 30;
      const sPct = totalIncomeTry > 0 ? Math.min(100, Math.round((totalSavingsPowerTry / totalIncomeTry) * 100)) : 20;

      return `
        <details class="plan-guide-card">
          <summary class="plan-guide-summary">
            <span>📘 50 / 30 / 20 Görsel Rehberi (3 Adımlı Kişisel Özet)</span>
            <span class="plan-guide-chevron">Aç / Kapat ▾</span>
          </summary>
          <div class="plan-guide-body">
            <div class="guide-media-slot" aria-label="50/30/20 görsel animasyon önizlemesi">
              <div class="guide-media-badge">Görsel Özet · Animasyon Yuvası</div>
              <svg class="guide-svg" viewBox="0 0 360 72" role="img" aria-label="50 30 20 dağılım şeması">
                <rect x="6" y="14" width="170" height="22" rx="6" fill="#4f46e5" opacity="0.88" class="guide-bar-anim" />
                <rect x="180" y="14" width="102" height="22" rx="6" fill="#f59e0b" opacity="0.88" class="guide-bar-anim d1" />
                <rect x="286" y="14" width="68" height="22" rx="6" fill="#10b981" opacity="0.88" class="guide-bar-anim d2" />
                <text x="91" y="29" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">%50 İhtiyaç</text>
                <text x="231" y="29" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">%30 İstek</text>
                <text x="320" y="29" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">%20 Birikim</text>
                <text x="91" y="54" text-anchor="middle" class="guide-svg-sub">Sende: %${nPct}</text>
                <text x="231" y="54" text-anchor="middle" class="guide-svg-sub">Sende: %${wPct}</text>
                <text x="320" y="54" text-anchor="middle" class="guide-svg-sub">Sende: %${sPct}</text>
              </svg>
            </div>
            <div class="guide-steps-grid">
              <div class="guide-step">
                <span class="guide-step-num">1</span>
                <div>
                  <strong>Temel İhtiyaçlar (%50)</strong>
                  <p>Hedef: ${formatMoney(nT, state)} · Mevcut: <strong>${formatMoney(needsTry, state)}</strong></p>
                </div>
              </div>
              <div class="guide-step">
                <span class="guide-step-num">2</span>
                <div>
                  <strong>İstek & Abonelikler (%30)</strong>
                  <p>Hedef: ${formatMoney(wT, state)} · Mevcut: <strong>${formatMoney(wantsTry, state)}</strong></p>
                </div>
              </div>
              <div class="guide-step">
                <span class="guide-step-num">3</span>
                <div>
                  <strong>Birikim & Kalan (%20)</strong>
                  <p>Hedef: ${formatMoney(sT, state)} · Mevcut: <strong>${formatMoney(totalSavingsPowerTry, state)}</strong></p>
                </div>
              </div>
            </div>
          </div>
        </details>
      `;
    }

    if (modelId === 'zero_based') {
      const assignedTry = breakdown.totalExpensesTry;
      const unassignedTry = totalIncomeTry - assignedTry;
      const assignedPct = totalIncomeTry > 0 ? Math.min(100, Math.round((assignedTry / totalIncomeTry) * 100)) : 0;

      return `
        <details class="plan-guide-card">
          <summary class="plan-guide-summary">
            <span>📘 Sıfır Tabanlı Bütçe Rehberi (3 Adımlı Kişisel Özet)</span>
            <span class="plan-guide-chevron">Aç / Kapat ▾</span>
          </summary>
          <div class="plan-guide-body">
            <div class="guide-media-slot" aria-label="Sıfır tabanlı bütçe görsel önizlemesi">
              <div class="guide-media-badge">Görsel Özet · Animasyon Yuvası</div>
              <svg class="guide-svg" viewBox="0 0 360 72" role="img" aria-label="Sıfır tabanlı denge şeması">
                <rect x="6" y="16" width="110" height="24" rx="7" fill="#2563eb" opacity="0.88" class="guide-bar-anim" />
                <text x="61" y="32" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">Gelir</text>
                <text x="128" y="32" text-anchor="middle" class="guide-svg-op">−</text>
                <rect x="140" y="16" width="116" height="24" rx="7" fill="#0891b2" opacity="0.88" class="guide-bar-anim d1" />
                <text x="198" y="32" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">Atanan (%${assignedPct})</text>
                <text x="268" y="32" text-anchor="middle" class="guide-svg-op">=</text>
                <rect x="280" y="16" width="74" height="24" rx="7" fill="${unassignedTry === 0 ? '#10b981' : unassignedTry < 0 ? '#ef4444' : '#f59e0b'}" opacity="0.9" class="guide-bar-anim d2" />
                <text x="317" y="32" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">${unassignedTry === 0 ? '0 ✓' : 'Hedef 0'}</text>
                <text x="180" y="58" text-anchor="middle" class="guide-svg-sub">Her kuruşa (gider, abonelik veya birikim) görev ver</text>
              </svg>
            </div>
            <div class="guide-steps-grid">
              <div class="guide-step">
                <span class="guide-step-num">1</span>
                <div>
                  <strong>Alınan Gelir Havuzu</strong>
                  <p>Dağıtılacak toplam: <strong>${formatMoney(totalIncomeTry, state)}</strong></p>
                </div>
              </div>
              <div class="guide-step">
                <span class="guide-step-num">2</span>
                <div>
                  <strong>Görev Atanan Kalemler</strong>
                  <p>Gider + abonelik: <strong>${formatMoney(assignedTry, state)}</strong> (%${assignedPct})</p>
                </div>
              </div>
              <div class="guide-step">
                <span class="guide-step-num">3</span>
                <div>
                  <strong>Sıfırlanacak Bakiye</strong>
                  <p>${
                    unassignedTry === 0
                      ? '<strong>Tam 0 dengesi sağlandı!</strong>'
                      : unassignedTry > 0
                      ? `<strong>${formatMoney(unassignedTry, state)}</strong> tutarını birikim veya kategoriye ata.`
                      : `<strong>${formatMoney(Math.abs(unassignedTry), state)}</strong> aşımı azaltarak 0'a çek.`
                  }</p>
                </div>
              </div>
            </div>
          </div>
        </details>
      `;
    }

    // Diğer 2 model için de sade 3 adımlı rehber
    const isDaily = modelId === 'daily_limit';
    const guideTitle = isDaily ? 'Günlük Limit Rehberi' : 'Önce Kendine Öde Rehberi';
    const pct = state.savingsTargetPct || 20;
    const stepText = isDaily
      ? [
          ['Fiili Kalan Bütçe', `Eldeki serbest tutar: <strong>${formatMoney(breakdown.remainingTry, state)}</strong>`],
          ['Maaşa Kalan Gün', `Dönem bitimine kalan süreye bölünür.`],
          ['Günlük Güvenli Limit', `Her gün bu tutarın altında kalarak ayı rahat kapatırsın.`],
        ]
      : [
          ['Önce Birikim Ayır', `Alınan gelirin %${pct}'i (<strong>${formatMoney(totalIncomeTry * (pct / 100), state)}</strong>) baştan kenara ayrılır.`],
          ['Sabitleri Karşıla', `Zorunlu gider ve abonelikler kalan havuzdan ödenir.`],
          ['Serbest Harca', `Geri kalan tutarı suçluluk duymadan harcayabilirsin.`],
        ];

    return `
      <details class="plan-guide-card">
        <summary class="plan-guide-summary">
          <span>📘 ${escapeHtml(guideTitle)} (3 Adımlı Özet)</span>
          <span class="plan-guide-chevron">Aç / Kapat ▾</span>
        </summary>
        <div class="plan-guide-body">
          <div class="guide-steps-grid">
            ${stepText
              .map(
                (st, idx) => `
              <div class="guide-step">
                <span class="guide-step-num">${idx + 1}</span>
                <div>
                  <strong>${st[0]}</strong>
                  <p>${st[1]}</p>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </details>
    `;
  }

  function renderBudgetModelsView(container) {
    const state = App.Store.getState();
    const breakdown = App.Store.getBudgetBreakdown();
    const { escapeHtml } = App.Utils;
    const { renderIcon } = App.Icons;
    const activeModel = state.budgetModel || '50_30_20';

    const cardsHtml = MODELS.map(
      (m) => `
        <div
          class="model-select-card ${activeModel === m.id ? 'active' : ''}"
          role="button"
          tabindex="0"
          data-model-id="${m.id}"
          aria-pressed="${activeModel === m.id ? 'true' : 'false'}"
        >
          <div class="model-card-title">
            <span>${escapeHtml(m.title)}</span>
            ${activeModel === m.id ? '<span class="model-active-dot">Seçili</span>' : ''}
          </div>
          <div class="model-card-desc">${escapeHtml(m.shortDesc)}</div>
          <div class="model-card-foot">
            <button
              type="button"
              class="model-watch-btn"
              data-watch-model="${m.id}"
              aria-label="${escapeHtml(m.title)} 30 saniyelik anlatım videosunu izle"
            >
              ▶ İzle (30 sn)
            </button>
          </div>
        </div>
      `
    ).join('');

    const activeMeta = MODELS.find((m) => m.id === activeModel) || MODELS[0];

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${renderIcon('target', 18)} Para Tutma & Tutarlılık Modelleri</h2>
            <p class="card-subtitle">Size en uygun bütçe stratejisini seçin; seçiminiz cihazınızda hatırlanır.</p>
          </div>
        </div>

        <div class="models-grid">
          ${cardsHtml}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(activeMeta.title)} — Plan Özeti</h2>
            <p class="card-subtitle">Mevcut gelir, gider ve aktif aboneliklerinize göre anlık uyum analizi</p>
          </div>
        </div>
        ${renderModelDetails(activeModel, state, breakdown)}
        ${renderPlanGuide(activeModel, state, breakdown)}
      </section>
    `;

    container.querySelectorAll('[data-watch-model]').forEach((watchBtn) => {
      watchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const model = MODELS.find((m) => m.id === watchBtn.dataset.watchModel);
        if (model) openModelVideoModal(model);
      });
    });

    container.querySelectorAll('[data-model-id]').forEach((card) => {
      card.addEventListener('click', () => {
        App.Store.setBudgetModel(card.dataset.modelId);
        App.UI.showToast('Plan modeli güncellendi.');
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          if (e.target && e.target.closest && e.target.closest('[data-watch-model]')) return;
          e.preventDefault();
          App.Store.setBudgetModel(card.dataset.modelId);
          App.UI.showToast('Plan modeli güncellendi.');
        }
      });
    });

    const slider = container.querySelector('#savings-pct-slider');
    if (slider) {
      slider.addEventListener('change', (e) => {
        App.Store.setSavingsTargetPct(e.target.value);
      });
    }
  }

  App.Features = App.Features || {};
  App.Features.BudgetModels = { renderBudgetModelsView };
})(window);
