/* ==========================================================================
   Denkva - Para Tutma ve Tutarlılık Plan Modelleri Modülü (i18n TR/EN/RU)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function t(key, params, fallback) {
    return App.I18n ? App.I18n.t(key, params, fallback) : fallback || key;
  }

  function trSuf(num, form) {
    return App.I18n && App.I18n.trNumberSuffix ? App.I18n.trNumberSuffix(num, form) : "'i";
  }

  function getLangSuffix() {
    const lang = App.I18n ? App.I18n.getLang() : 'tr';
    if (lang === 'en') return '-en';
    if (lang === 'ru') return '-ru';
    return '';
  }

  function getMediaPaths(baseSlug) {
    const sfx = getLangSuffix();
    return {
      videoSrc: `./assets/videos/${baseSlug}${sfx}.mp4`,
      posterSrc: `./assets/videos/${baseSlug}${sfx}-poster.jpg`,
    };
  }

  function getModels() {
    const m50 = getMediaPaths('model-50-30-20');
    const mPyf = getMediaPaths('model-pay-yourself-first');
    const mZero = getMediaPaths('model-zero-based');
    const mDaily = getMediaPaths('model-daily-limit');
    return [
      {
        id: '50_30_20',
        title: t('plans.m50Title', null, '50 / 30 / 20 Kuralı'),
        shortDesc: t('plans.m50Short', null, '%50 ihtiyaç, %30 istek, %20 birikim dengesi'),
        summary: t('plans.m50Summary', null, 'Gelirini %50 temel ihtiyaçlar, %30 keyfi istekler ve %20 birikim olarak üç net parçaya bölen dengeli başlangıç modeli.'),
        videoSrc: m50.videoSrc,
        posterSrc: m50.posterSrc,
      },
      {
        id: 'pay_yourself_first',
        title: t('plans.mPyfTitle', null, 'Önce Kendine Öde'),
        shortDesc: t('plans.mPyfShort', null, 'Gelir gelir gelmez önce birikimi ayır'),
        summary: t('plans.mPyfSummary', null, 'Maaş yattığı gün daha harcama yapmadan hedeflediğin birikimi ayrı bir hesaba aktarıp kalanı rahatça harcama yöntemi.'),
        videoSrc: mPyf.videoSrc,
        posterSrc: mPyf.posterSrc,
      },
      {
        id: 'zero_based',
        title: t('plans.mZeroTitle', null, 'Sıfır Tabanlı Bütçe'),
        shortDesc: t('plans.mZeroShort', null, 'Gelirin her kuruşuna bir görev ata'),
        summary: t('plans.mZeroSummary', null, 'Ay başında gelirinin her kuruşuna önceden bir görev vererek atanmamış bakiyeyi tam sıfıra indiren tam kontrol sistemi.'),
        videoSrc: mZero.videoSrc,
        posterSrc: mZero.posterSrc,
      },
      {
        id: 'daily_limit',
        title: t('plans.mDailyTitle', null, 'Günlük Harcama Limiti'),
        shortDesc: t('plans.mDailyShort', null, 'Maaş gününe kalan güne göre günlük bütçe'),
        summary: t('plans.mDailySummary', null, 'Sabit giderler ve birikim çıktıktan sonra kalan tutarı maaş gününe bölerek tek bir günlük limite odaklanan pratik yöntem.'),
        videoSrc: mDaily.videoSrc,
        posterSrc: mDaily.posterSrc,
      },
    ];
  }

  let activeModalVideoCtx = null;

  function syncVideoElementSource(videoEl, videoSrc, posterSrc) {
    if (!videoEl) return;
    try {
      videoEl.pause();
      videoEl.currentTime = 0;
    } catch (e) {
      // ignore
    }
    videoEl.setAttribute('poster', posterSrc);
    videoEl.poster = posterSrc;
    const srcEl = videoEl.querySelector('source');
    if (srcEl) {
      srcEl.setAttribute('src', videoSrc);
    }
    videoEl.setAttribute('src', videoSrc);
    try {
      videoEl.load();
    } catch (e) {
      // ignore
    }
  }

  if (App.I18n && App.I18n.subscribe) {
    App.I18n.subscribe(() => {
      const models = getModels();
      // Açık video modalı varsa canlı olarak yeni dile geçir
      if (activeModalVideoCtx && activeModalVideoCtx.videoEl && activeModalVideoCtx.videoEl.isConnected) {
        const fresh = models.find((m) => m.id === activeModalVideoCtx.modelId);
        if (fresh) {
          syncVideoElementSource(activeModalVideoCtx.videoEl, fresh.videoSrc, fresh.posterSrc);
          const modalTitleEl = document.getElementById('modal-title');
          if (modalTitleEl) {
            modalTitleEl.textContent = t('plans.modalTitle', { title: fresh.title }, `${fresh.title} — 30 sn Anlatım`);
          }
          if (activeModalVideoCtx.summaryEl) {
            activeModalVideoCtx.summaryEl.textContent = fresh.summary;
          }
          if (activeModalVideoCtx.closeBtn) {
            activeModalVideoCtx.closeBtn.textContent = t('common.close', null, 'Kapat');
          }
          if (activeModalVideoCtx.selectBtn) {
            const isSel = (App.Store.getState().budgetModel || '50_30_20') === fresh.id;
            activeModalVideoCtx.selectBtn.textContent = isSel
              ? t('plans.alreadySelectedBtn', null, 'Şu An Seçili Model')
              : t('plans.selectModelBtn', null, 'Bu Modeli Seç');
          }
        }
      }
      // Sayfadaki gömülü rehber videosu açıksa durdur ve yeni dile geçir
      const inlineVid = document.getElementById('plan-guide-inline-video');
      if (inlineVid && inlineVid.isConnected) {
        const activeId = App.Store.getState().budgetModel || '50_30_20';
        const fresh = models.find((m) => m.id === activeId) || models[0];
        syncVideoElementSource(inlineVid, fresh.videoSrc, fresh.posterSrc);
      }
    });
  }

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
            ${escapeHtml(t('plans.videoUnsupported', null, 'Tarayıcınız video oynatmayı desteklemiyor.'))}
          </video>
        </div>
        <p class="model-video-summary">${escapeHtml(model.summary)}</p>
        <div class="modal-actions" style="justify-content:space-between; margin-top:12px;">
          <button type="button" id="mv-close-btn" class="btn btn-secondary">${escapeHtml(t('common.close', null, 'Kapat'))}</button>
          <button type="button" id="mv-select-btn" class="btn btn-primary" ${isSelected ? 'disabled' : ''}>
            ${escapeHtml(isSelected ? t('plans.alreadySelectedBtn', null, 'Şu An Seçili Model') : t('plans.selectModelBtn', null, 'Bu Modeli Seç'))}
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
      activeModalVideoCtx = null;
    }

    App.UI.openModal(
      t('plans.modalTitle', { title: model.title }, `${model.title} — 30 sn Anlatım`),
      html,
      (root, close) => {
        mountedVideo = root.querySelector('#model-explainer-video');
        const closeBtn = root.querySelector('#mv-close-btn');
        const selectBtn = root.querySelector('#mv-select-btn');
        const summaryEl = root.querySelector('.model-video-summary');
        activeModalVideoCtx = {
          modelId: model.id,
          videoEl: mountedVideo,
          summaryEl,
          closeBtn,
          selectBtn,
        };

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
            App.UI.showToast(t('plans.selectedToast', { title: model.title }, `${model.title} aktif plan modeli olarak seçildi.`));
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

    let statusText = t('plans.statusGood', null, 'Hedefe Uygun');
    let statusClass = 'good';
    if (invertGood) {
      if (actualTry >= targetTry) {
        statusText = t('plans.statusMet', null, 'Hedef Tuttu');
        statusClass = 'good';
      } else if (actualTry >= targetTry * 0.6) {
        statusText = t('plans.statusNear', null, 'Hedefe Yakın');
        statusClass = 'warn';
      } else {
        statusText = t('plans.statusBelow', null, 'Hedefin Altında');
        statusClass = 'bad';
      }
    } else {
      if (actualTry > targetTry) {
        statusText = t('plans.statusOver', null, 'Limit Aşıldı');
        statusClass = 'bad';
      } else if (actualTry >= targetTry * 0.85) {
        statusText = t('plans.statusClose', null, 'Sınıra Yakın');
        statusClass = 'warn';
      }
    }

    const diffText =
      diffTry === 0
        ? t('plans.exactTarget', null, 'Tam hedefte')
        : diffTry > 0
        ? t('plans.diffOver', { amount: formatMoney(diffTry, state) }, `+${formatMoney(diffTry, state)} fark`)
        : t('plans.diffRoom', { amount: formatMoney(Math.abs(diffTry), state) }, `${formatMoney(Math.abs(diffTry), state)} boşluk`);

    return `
      <div class="plan-metric-card">
        <div class="plan-metric-top">
          <strong>${escapeHtml(label)}</strong>
          <span class="plan-status ${statusClass}">${escapeHtml(statusText)}</span>
        </div>
        <div class="plan-metric-nums">
          <span>${escapeHtml(t('plans.actual', null, 'Mevcut'))}: <strong>${formatMoney(actualTry, state)}</strong></span>
          <span>${escapeHtml(t('plans.target', null, 'Hedef'))}: <strong>${formatMoney(targetTry, state)}</strong></span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%; background:${escapeHtml(color)};"></div>
        </div>
        <div class="plan-metric-foot">
          <span>${escapeHtml(t('plans.fillPct', { pct }, `%${pct} doluluk`))}</span>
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
          <strong>${escapeHtml(t('plans.noIncomeTitle', null, 'Plan analizi için önce gelirinizi girin'))}${expectedIncomeTry > 0 ? ' (' + escapeHtml(formatMoney(expectedIncomeTry, state)) + ')' : ''}</strong>
          <p>${escapeHtml(t('plans.noIncomeSub', null, 'Geliriniz "Alındı" olarak işaretlendiğinde seçtiğiniz planın fiili hedefleri otomatik hesaplanır.'))}</p>
        </div>
      `;
    }

    const expectedBanner =
      expectedIncomeTry > 0
        ? `<div class="hero-expected-note" style="margin:0 0 12px;">
            <span><strong>${escapeHtml(t('plans.expectedExcluded', null, 'Beklenen Gelir (Fiili plana dahil değil):'))}</strong></span>
            <strong>+${formatMoney(expectedIncomeTry, state)}</strong>
          </div>`
        : '';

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
        <p class="plan-intro">${t('plans.m50Intro', null, '')}</p>
        <div class="plan-metrics-stack">
          ${renderPlanRow(t('plans.m50Needs', null, 'Temel İhtiyaçlar (%50)'), needsTry, needTarget, '#4f46e5', state, false)}
          ${renderPlanRow(t('plans.m50Wants', null, 'İstekler & Abonelikler (%30)'), wantsTry, wantTarget, '#f59e0b', state, false)}
          ${renderPlanRow(t('plans.m50Savings', null, 'Birikim & Kalan Bütçe (%20)'), totalSavingsPowerTry, saveTarget, '#10b981', state, true)}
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
        <p class="plan-intro">${t('plans.mPyfIntro', { pct, rem: 100 - pct }, '')}</p>
        <div class="plan-slider-box">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; font-size:0.86rem;">
            <label for="savings-pct-slider" style="font-weight:700;">${escapeHtml(t('plans.mPyfSlider', null, 'Hedef Birikim Oranı'))}</label>
            <strong style="color:var(--accent-600);">${pct}% (${formatMoney(saveTarget, state)})</strong>
          </div>
          <input id="savings-pct-slider" type="range" min="5" max="50" step="5" value="${pct}" style="width:100%;" />
        </div>
        <div class="plan-metrics-stack">
          ${renderPlanRow(t('plans.mPyfSaveRow', { pct }, `Önce Kendine Öde — Birikim (%${pct})`), totalSavingsPowerTry, saveTarget, '#10b981', state, true)}
          ${renderPlanRow(t('plans.mPyfPoolRow', { pct: 100 - pct }, `Serbest Harcama Havuzu (%${100 - pct})`), nonSavingsSpent, spendPoolTarget, '#3b82f6', state, false)}
        </div>
      `;
    }

    if (modelId === 'zero_based') {
      const assignedTry = totalExpensesTry;
      const unassignedTry = totalIncomeTry - assignedTry;
      const assignedPct = Math.min(100, Math.round((assignedTry / totalIncomeTry) * 100));

      let summaryMsg = '';
      if (unassignedTry > 0) {
        summaryMsg = t('plans.mZeroMsgPos', { amount: formatMoney(unassignedTry, state) }, '');
      } else if (unassignedTry === 0) {
        summaryMsg = t('plans.mZeroMsgZero', null, '');
      } else {
        summaryMsg = t('plans.mZeroMsgNeg', { amount: formatMoney(Math.abs(unassignedTry), state) }, '');
      }

      return `
        ${expectedBanner}
        <p class="plan-intro">${t('plans.mZeroIntro', null, '')}</p>
        <div class="kpi-grid" style="margin-bottom:14px;">
          <div class="kpi-card">
            <div class="kpi-label">${escapeHtml(t('plans.mZeroAssigned', null, 'Planlanan / Atanan'))}</div>
            <div class="kpi-value" style="font-size:1.2rem;">${formatMoney(assignedTry, state)}</div>
            <div class="kpi-meta">${escapeHtml(t('plans.mZeroShareInc', { pct: assignedPct, suf: trSuf(assignedPct, 'acc') }, `Gelirin %${assignedPct}${trSuf(assignedPct, 'acc')}`))}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">${escapeHtml(t('plans.mZeroUnassigned', null, 'Atanmamış Bakiye'))}</div>
            <div class="kpi-value" style="font-size:1.2rem; color:${unassignedTry < 0 ? 'var(--danger)' : unassignedTry === 0 ? 'var(--success)' : 'var(--accent-600)'};">
              ${formatMoney(unassignedTry, state)}
            </div>
            <div class="kpi-meta">${escapeHtml(unassignedTry === 0 ? t('plans.mZeroBalanced', null, 'Tam dengede') : unassignedTry > 0 ? t('plans.mZeroWaiting', null, 'Görev bekliyor') : t('plans.mZeroOver', null, 'Bütçe aşımı'))}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">${escapeHtml(t('plans.mZeroActiveItems', null, 'Aktif Kalem Sayısı'))}</div>
            <div class="kpi-value" style="font-size:1.2rem;">${breakdown.categoryFlows.length}</div>
            <div class="kpi-meta">${escapeHtml(t('plans.mZeroItemsMeta', null, 'Kategori + abonelik grubu'))}</div>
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
      <p class="plan-intro">${t('plans.mDailyIntro', { day: state.payday }, '')}</p>
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-card highlight">
          <div class="kpi-label">${escapeHtml(t('plans.mDailyToday', null, 'Bugünkü Güvenli Limit'))}</div>
          <div class="kpi-value">${formatMoney(dailySafeTry, state)}</div>
          <div class="kpi-meta">${escapeHtml(t('plans.mDailyAvg', null, 'Günlük ortalama limit'))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${escapeHtml(t('plans.mDailyWeekly', null, 'Haftalık Limit'))}</div>
          <div class="kpi-value" style="font-size:1.25rem;">${formatMoney(weeklySafeTry, state)}</div>
          <div class="kpi-meta">${escapeHtml(t('plans.mDailyNextDays', { days: Math.min(7, daysRemaining) }, `Önümüzdeki ${Math.min(7, daysRemaining)} gün için`))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${escapeHtml(t('plans.mDailyDaysLeft', null, 'Maaşa Kalan Süre'))}</div>
          <div class="kpi-value" style="font-size:1.25rem;">${escapeHtml(t('plans.mDailyDaysVal', { days: daysRemaining }, `${daysRemaining} gün`))}</div>
          <div class="kpi-meta">${escapeHtml(t('plans.mDailyNextPayday', { date: paydayInfo.dateLabel }, `Sonraki maaş: ${paydayInfo.dateLabel}`))}</div>
        </div>
      </div>
      <div class="plan-callout">
        ${
          remainingTry <= 0
            ? t('plans.mDailyMsgZero', null, '')
            : paceOk
            ? t('plans.mDailyMsgOk', { amount: formatMoney(dailySafeTry, state) }, '')
            : t('plans.mDailyMsgTight', { days: daysRemaining, amount: formatMoney(dailySafeTry, state) }, '')
        }
      </div>
    `;
  }

  function renderGuideVideoSlot(modelId, models) {
    const { escapeHtml } = App.Utils;
    const { renderIcon } = App.Icons;
    const model = models.find((m) => m.id === modelId) || models[0];
    return `
      <div class="guide-video-card" aria-label="${escapeHtml(model.title)}">
        <div class="guide-video-head">
          <span class="guide-video-badge">${renderIcon('play', 13)} ${escapeHtml(t('plans.guideVideoBadge', { title: model.title }, `${model.title} · Türkçe Sesli Video Anlatım (30 sn)`))}</span>
          <button
            type="button"
            class="guide-video-modal-btn"
            data-watch-model="${escapeHtml(model.id)}"
            title="${escapeHtml(t('plans.openLarge', null, 'Büyük İzle'))}"
          >
            ⤢ ${escapeHtml(t('plans.openLarge', null, 'Büyük İzle'))}
          </button>
        </div>
        <div class="guide-video-frame">
          <video
            id="plan-guide-inline-video"
            class="guide-inline-video"
            controls
            playsinline
            preload="none"
            poster="${escapeHtml(model.posterSrc)}"
          >
            <source src="${escapeHtml(model.videoSrc)}" type="video/mp4" />
            ${escapeHtml(t('plans.videoUnsupported', null, 'Tarayıcınız video oynatmayı desteklemiyor.'))}
          </video>
        </div>
        <p class="guide-video-caption">${escapeHtml(model.summary)}</p>
      </div>
    `;
  }

  function renderPlanGuide(modelId, state, breakdown, models) {
    const { escapeHtml, formatMoney } = App.Utils;
    const totalIncomeTry = breakdown.receivedIncomeTry;
    const videoSlotHtml = renderGuideVideoSlot(modelId, models);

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
    const toggleLbl = escapeHtml(t('plans.openClose', null, 'Aç / Kapat'));
    const tgtLbl = escapeHtml(t('plans.target', null, 'Hedef'));
    const actLbl = escapeHtml(t('plans.actual', null, 'Mevcut'));

    if (modelId === '50_30_20') {
      const nT = totalIncomeTry * 0.5;
      const wT = totalIncomeTry * 0.3;
      const sT = totalIncomeTry * 0.2;

      return `
        <details class="plan-guide-card" open>
          <summary class="plan-guide-summary">
            <span>${escapeHtml(t('plans.m50Guide', null, '50 / 30 / 20 Görsel Rehberi & Video Anlatım'))}</span>
            <span class="plan-guide-chevron">${toggleLbl} ▾</span>
          </summary>
          <div class="plan-guide-body">
            ${videoSlotHtml}
            <div class="guide-steps-grid">
              <div class="guide-step">
                <span class="guide-step-num">1</span>
                <div>
                  <strong>${escapeHtml(t('plans.m50Needs', null, 'Temel İhtiyaçlar (%50)'))}</strong>
                  <p>${tgtLbl}: ${formatMoney(nT, state)} · ${actLbl}: <strong>${formatMoney(needsTry, state)}</strong></p>
                </div>
              </div>
              <div class="guide-step">
                <span class="guide-step-num">2</span>
                <div>
                  <strong>${escapeHtml(t('plans.m50Wants', null, 'İstekler & Abonelikler (%30)'))}</strong>
                  <p>${tgtLbl}: ${formatMoney(wT, state)} · ${actLbl}: <strong>${formatMoney(wantsTry, state)}</strong></p>
                </div>
              </div>
              <div class="guide-step">
                <span class="guide-step-num">3</span>
                <div>
                  <strong>${escapeHtml(t('plans.m50Savings', null, 'Birikim & Kalan Bütçe (%20)'))}</strong>
                  <p>${tgtLbl}: ${formatMoney(sT, state)} · ${actLbl}: <strong>${formatMoney(totalSavingsPowerTry, state)}</strong></p>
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
        <details class="plan-guide-card" open>
          <summary class="plan-guide-summary">
            <span>${escapeHtml(t('plans.mZeroGuide', null, 'Sıfır Tabanlı Bütçe Görsel Rehberi & Video Anlatım'))}</span>
            <span class="plan-guide-chevron">${toggleLbl} ▾</span>
          </summary>
          <div class="plan-guide-body">
            ${videoSlotHtml}
            <div class="guide-steps-grid">
              <div class="guide-step">
                <span class="guide-step-num">1</span>
                <div>
                  <strong>${escapeHtml(t('plans.guideZeroStep1Title', null, 'Alınan Gelir Havuzu'))}</strong>
                  <p>${t('plans.guideZeroStep1Body', { amount: formatMoney(totalIncomeTry, state) }, '')}</p>
                </div>
              </div>
              <div class="guide-step">
                <span class="guide-step-num">2</span>
                <div>
                  <strong>${escapeHtml(t('plans.guideZeroStep2Title', null, 'Görev Atanan Kalemler'))}</strong>
                  <p>${t('plans.guideZeroStep2Body', { amount: formatMoney(assignedTry, state), pct: assignedPct }, '')}</p>
                </div>
              </div>
              <div class="guide-step">
                <span class="guide-step-num">3</span>
                <div>
                  <strong>${escapeHtml(t('plans.guideZeroStep3Title', null, 'Sıfırlanacak Bakiye'))}</strong>
                  <p>${
                    unassignedTry === 0
                      ? t('plans.guideZeroStep3Zero', null, '')
                      : unassignedTry > 0
                      ? t('plans.guideZeroStep3Pos', { amount: formatMoney(unassignedTry, state) }, '')
                      : t('plans.guideZeroStep3Neg', { amount: formatMoney(Math.abs(unassignedTry), state) }, '')
                  }</p>
                </div>
              </div>
            </div>
          </div>
        </details>
      `;
    }

    const isDaily = modelId === 'daily_limit';
    const guideTitle = isDaily
      ? t('plans.mDailyGuide', null, 'Günlük Limit Görsel Rehberi & Video Anlatım')
      : t('plans.mPyfGuide', null, 'Önce Kendine Öde Görsel Rehberi & Video Anlatım');
    const pct = state.savingsTargetPct || 20;
    const stepText = isDaily
      ? [
          [t('plans.guideDaily1T', null, 'Fiili Kalan Bütçe'), t('plans.guideDaily1B', { amount: formatMoney(breakdown.remainingTry, state) }, '')],
          [t('plans.guideDaily2T', null, 'Maaşa Kalan Gün'), t('plans.guideDaily2B', null, '')],
          [t('plans.guideDaily3T', null, 'Günlük Güvenli Limit'), t('plans.guideDaily3B', null, '')],
        ]
      : [
          [t('plans.guidePyf1T', null, 'Önce Birikim Ayır'), t('plans.guidePyf1B', { pct, suf: trSuf(pct, 'acc'), amount: formatMoney(totalIncomeTry * (pct / 100), state) }, '')],
          [t('plans.guidePyf2T', null, 'Sabitleri Karşıla'), t('plans.guidePyf2B', null, '')],
          [t('plans.guidePyf3T', null, 'Serbest Harca'), t('plans.guidePyf3B', null, '')],
        ];

    return `
      <details class="plan-guide-card" open>
        <summary class="plan-guide-summary">
          <span>${escapeHtml(guideTitle)}</span>
          <span class="plan-guide-chevron">${toggleLbl} ▾</span>
        </summary>
        <div class="plan-guide-body">
          ${videoSlotHtml}
          <div class="guide-steps-grid">
            ${stepText
              .map(
                (st, idx) => `
              <div class="guide-step">
                <span class="guide-step-num">${idx + 1}</span>
                <div>
                  <strong>${escapeHtml(st[0])}</strong>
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
    const models = getModels();

    const cardsHtml = models
      .map(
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
            ${activeModel === m.id ? `<span class="model-active-dot">${escapeHtml(t('plans.selected', null, 'Seçili'))}</span>` : ''}
          </div>
          <div class="model-card-desc">${escapeHtml(m.shortDesc)}</div>
          <div class="model-card-foot">
            <button
              type="button"
              class="model-watch-btn"
              data-watch-model="${m.id}"
              aria-label="${escapeHtml(m.title)} — ${escapeHtml(t('plans.watchBtn', null, 'İzle (30 sn)'))}"
            >
              ${renderIcon('play', 12)} ${escapeHtml(t('plans.watchBtn', null, 'İzle (30 sn)'))}
            </button>
          </div>
        </div>
      `
      )
      .join('');

    const activeMeta = models.find((m) => m.id === activeModel) || models[0];

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${renderIcon('target', 18)} ${escapeHtml(t('plans.title', null, 'Para Tutma & Tutarlılık Modelleri'))}</h2>
            <p class="card-subtitle">${escapeHtml(t('plans.subtitle', null, 'Size en uygun bütçe stratejisini seçin; seçiminiz cihazınızda hatırlanır.'))}</p>
          </div>
        </div>

        <div class="models-grid">
          ${cardsHtml}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(activeMeta.title)} — ${escapeHtml(t('plans.summarySuffix', null, 'Plan Özeti'))}</h2>
            <p class="card-subtitle">${escapeHtml(t('plans.summarySub', null, 'Mevcut gelir, gider ve aktif aboneliklerinize göre anlık uyum analizi'))}</p>
          </div>
        </div>
        ${renderModelDetails(activeModel, state, breakdown)}
        ${renderPlanGuide(activeModel, state, breakdown, models)}
      </section>
    `;

    container.querySelectorAll('[data-watch-model]').forEach((watchBtn) => {
      watchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const model = models.find((m) => m.id === watchBtn.dataset.watchModel);
        if (model) openModelVideoModal(model);
      });
    });

    container.querySelectorAll('[data-model-id]').forEach((card) => {
      card.addEventListener('click', () => {
        App.Store.setBudgetModel(card.dataset.modelId);
        App.UI.showToast(t('plans.updatedToast', null, 'Plan modeli güncellendi.'));
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          if (e.target && e.target.closest && e.target.closest('[data-watch-model]')) return;
          e.preventDefault();
          App.Store.setBudgetModel(card.dataset.modelId);
          App.UI.showToast(t('plans.updatedToast', null, 'Plan modeli güncellendi.'));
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
