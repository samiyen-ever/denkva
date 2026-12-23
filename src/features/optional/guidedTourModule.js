/* ==========================================================================
   MaaşAkışı v2 — Aşama 2: Sakin & Sade Keşif Turu (Spotlight + Cam Rehber)
   5 Durak · Esc/Ok Tuşları · 390px Mobil Alt Kart · Tekrar Başlatılabilir
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  let navigateTabFn = null;
  let active = false;
  let currentStep = 0;
  let repositionTimer = null;
  let previousFocusEl = null;
  let rootEl = null;
  let ringEl = null;
  let popEl = null;
  let offerEl = null;
  let listenersBound = false;

  const TOUR_STEPS = [
    {
      id: 'hero',
      title: 'Anlık Durum Kartı',
      body: 'Şu an cebinde kalan net tutarı ve ay sonuna kadar günlük rahat harcama limitini tek bakışta gösterir. Harcama tempon dönem ilerlemesiyle burada dengelenir.',
      selectors: ['.hero-budget-card'],
      sticky: false,
      pad: 8,
    },
    {
      id: 'quick_entry',
      title: 'Hızlı Giriş Çubuğu',
      body: 'Uzun form açmadan kahve 120 ya da market 450+180 yazıp saniyeler içinde kayıt ekleyebilirsin. Kategori tahmini otomatik yapılır.',
      selectors: ['#quick-entry-mount'],
      sticky: false,
      pad: 8,
    },
    {
      id: 'focus_tabs',
      title: '4 Alt Sekme',
      body: 'Yaklaşan ödemelerin, birikim kavanozların, borç planın ve banka/kart takibin Genel Akış, Bugün & Yaklaşanlar, Tampon & Plan ve Varlık & Kartlar sekmelerinde düzenli durur.',
      selectors: ['.focus-bar'],
      sticky: false,
      pad: 6,
    },
    {
      id: 'top_tools',
      title: 'Üst Araç Çubuğu (✨, 🎨, 👁️)',
      body: "Asistan'a bütçenle ilgili soru sorabilir, Görünüm Stüdyosu'ndan tema ve atmosfer seçebilir, tek tıkla Gizlilik Modu'nu açabilirsin.",
      selectors: ['#ai-drawer-open-btn', '#theme-gallery-open-btn', '#privacy-toggle-btn'],
      sticky: true,
      pad: 6,
    },
    {
      id: 'settings',
      title: 'Araçlar & Yedekleme (⚙️)',
      body: 'Tüm verilerin yalnızca bu cihazda kalır; buradan şifreli (.denkva) veya JSON yedek alabilir, istersen bu turu dilediğin zaman tekrar başlatabilirsin.',
      selectors: ['#tools-nav-btn'],
      sticky: true,
      pad: 6,
    },
  ];

  function markTourCompleted() {
    if (App.Features.OnboardingWizard && App.Features.OnboardingWizard.setFlags) {
      App.Features.OnboardingWizard.setFlags({ tourCompleted: true });
    }
  }

  function dismissTourOffer(markDone) {
    if (offerEl && offerEl.parentNode) {
      offerEl.parentNode.removeChild(offerEl);
    }
    offerEl = null;
    if (markDone) markTourCompleted();
  }

  function showTourOffer() {
    if (active) return;
    dismissTourOffer(false);

    offerEl = document.createElement('div');
    offerEl.id = 'tour-offer-card';
    offerEl.className = 'tour-offer-card';
    offerEl.setAttribute('role', 'dialog');
    offerEl.setAttribute('aria-label', 'Keşif turu teklifi');
    offerEl.innerHTML = `
      <div class="tour-offer-text">
        <strong>Her şey yerli yerine oturdu.</strong>
        <span>30 saniyede nerede ne olduğunu göstereyim mi?</span>
      </div>
      <div class="tour-offer-actions">
        <button type="button" id="tour-offer-skip" class="btn btn-secondary btn-sm">Kendim Keşfederim</button>
        <button type="button" id="tour-offer-start" class="btn btn-primary btn-sm">Göster</button>
      </div>
    `;
    document.body.appendChild(offerEl);

    offerEl.querySelector('#tour-offer-start').addEventListener('click', () => {
      dismissTourOffer(false);
      startTour();
    });
    offerEl.querySelector('#tour-offer-skip').addEventListener('click', () => {
      dismissTourOffer(true);
    });
  }

  function getCombinedRect(selectors) {
    let minL = Infinity;
    let minT = Infinity;
    let maxR = -Infinity;
    let maxB = -Infinity;
    let found = false;

    selectors.forEach((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      found = true;
      if (r.left < minL) minL = r.left;
      if (r.top < minT) minT = r.top;
      if (r.right > maxR) maxR = r.right;
      if (r.bottom > maxB) maxB = r.bottom;
    });

    if (!found) return null;
    return {
      left: minL,
      top: minT,
      right: maxR,
      bottom: maxB,
      width: Math.max(1, maxR - minL),
      height: Math.max(1, maxB - minT),
    };
  }

  function ensureTourDom() {
    if (rootEl && document.body.contains(rootEl)) return;
    rootEl = document.createElement('div');
    rootEl.id = 'guided-tour-root';
    rootEl.className = 'tour-root';
    rootEl.innerHTML = `
      <div class="tour-click-shield" aria-hidden="true"></div>
      <div id="tour-spotlight-ring" class="tour-spotlight-ring" aria-hidden="true"></div>
      <div id="tour-popover" class="tour-popover" role="dialog" aria-modal="true" aria-live="polite"></div>
    `;
    document.body.appendChild(rootEl);
    ringEl = rootEl.querySelector('#tour-spotlight-ring');
    popEl = rootEl.querySelector('#tour-popover');
  }

  function positionSpotlightAndPopover() {
    if (!active || !rootEl || !ringEl || !popEl) return;
    const step = TOUR_STEPS[currentStep];
    if (!step) return;

    const vw = Math.max(1, global.innerWidth || document.documentElement.clientWidth || 1280);
    const vh = Math.max(1, global.innerHeight || document.documentElement.clientHeight || 720);
    const isMobile = vw <= 640;
    const pad = step.pad || 6;

    const rawRect = getCombinedRect(step.selectors);
    if (rawRect) {
      const rl = Math.max(4, rawRect.left - pad);
      const rt = Math.max(4, rawRect.top - pad);
      const rr = Math.min(vw - 4, rawRect.right + pad);
      const rb = Math.min(vh - 4, rawRect.bottom + pad);
      const rw = Math.max(24, rr - rl);
      const rh = Math.max(24, rb - rt);

      ringEl.style.left = rl + 'px';
      ringEl.style.top = rt + 'px';
      ringEl.style.width = rw + 'px';
      ringEl.style.height = rh + 'px';
      ringEl.classList.remove('is-hidden');

      if (!isMobile) {
        popEl.classList.remove('is-mobile-dock');
        popEl.style.width = '';
        popEl.style.maxWidth = Math.min(348, vw - 28) + 'px';
        const pw = popEl.offsetWidth || 340;
        const ph = popEl.offsetHeight || 170;

        let pLeft = rl + rw / 2 - pw / 2;
        if (step.id === 'settings' || step.id === 'top_tools') {
          pLeft = rr - pw;
        }
        pLeft = Math.min(Math.max(14, pLeft), vw - pw - 14);

        const spaceBelow = vh - (rb + 14);
        const spaceAbove = rt - 14;
        let pTop;
        if (spaceBelow >= ph || spaceBelow >= spaceAbove) {
          pTop = rb + 14;
        } else {
          pTop = rt - ph - 14;
        }
        pTop = Math.min(Math.max(14, pTop), vh - ph - 14);

        popEl.style.left = Math.round(pLeft) + 'px';
        popEl.style.top = Math.round(pTop) + 'px';
        popEl.style.bottom = 'auto';
        popEl.style.right = 'auto';
      } else {
        popEl.classList.add('is-mobile-dock');
        popEl.style.left = '';
        popEl.style.right = '';
        popEl.style.top = '';
        popEl.style.bottom = '';
        popEl.style.maxWidth = '';
      }
    } else {
      ringEl.classList.add('is-hidden');
      if (isMobile) {
        popEl.classList.add('is-mobile-dock');
      } else {
        popEl.classList.remove('is-mobile-dock');
        popEl.style.left = Math.max(14, (vw - 336) / 2) + 'px';
        popEl.style.top = Math.max(14, (vh - 180) / 2) + 'px';
      }
    }
  }

  function renderCurrentStep(shouldScroll) {
    if (!active || !popEl) return;
    const { escapeHtml } = App.Utils;
    const step = TOUR_STEPS[currentStep];
    const isFirst = currentStep === 0;
    const isLast = currentStep === TOUR_STEPS.length - 1;

    popEl.innerHTML = `
      <div class="tour-pop-head">
        <span class="tour-step-badge">${currentStep + 1} / ${TOUR_STEPS.length}</span>
        <button type="button" id="tour-btn-close" class="btn-icon-sm tour-close-btn" aria-label="Turu kapat">×</button>
      </div>
      <h4 class="tour-pop-title">${escapeHtml(step.title)}</h4>
      <p class="tour-pop-body">${escapeHtml(step.body)}</p>
      <div class="tour-pop-footer">
        <button type="button" id="tour-btn-prev" class="btn btn-secondary btn-sm" ${isFirst ? 'disabled' : ''}>← Geri</button>
        <button type="button" id="tour-btn-next" class="btn btn-primary btn-sm">${isLast ? 'Bitir ✓' : 'İleri →'}</button>
      </div>
    `;

    popEl.querySelector('#tour-btn-close').addEventListener('click', () => stopTour(true));
    popEl.querySelector('#tour-btn-prev').addEventListener('click', prevStep);
    popEl.querySelector('#tour-btn-next').addEventListener('click', nextStep);

    const firstTarget = document.querySelector(step.selectors[0]);
    if (shouldScroll && firstTarget && !step.sticky && typeof firstTarget.scrollIntoView === 'function') {
      firstTarget.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      positionSpotlightAndPopover();
      if (repositionTimer) clearTimeout(repositionTimer);
      repositionTimer = setTimeout(positionSpotlightAndPopover, 260);
    } else {
      if (shouldScroll && step.sticky) {
        global.scrollTo({ top: 0, behavior: 'auto' });
      }
      positionSpotlightAndPopover();
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      if (active) {
        e.preventDefault();
        stopTour(true);
      } else if (offerEl) {
        dismissTourOffer(true);
      }
      return;
    }
    if (!active) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextStep();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prevStep();
    }
  }

  function onViewportChange() {
    if (!active) return;
    positionSpotlightAndPopover();
  }

  function bindGlobalListeners() {
    if (listenersBound) return;
    listenersBound = true;
    document.addEventListener('keydown', onKeyDown);
    global.addEventListener('resize', onViewportChange, { passive: true });
    global.addEventListener('scroll', onViewportChange, { passive: true });
  }

  function startTour() {
    dismissTourOffer(false);
    if (App.UI && App.UI.closeModal) {
      App.UI.closeModal();
    }
    if (!active) {
      previousFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    bindGlobalListeners();

    if (typeof navigateTabFn === 'function') {
      navigateTabFn('overview', 'overview');
    } else if (App.Store && App.Store.setFocusView) {
      App.Store.setFocusView('overview');
    }

    ensureTourDom();
    active = true;
    currentStep = 0;

    requestAnimationFrame(() => {
      if (!active) return;
      renderCurrentStep(true);
      const nextBtn = popEl && popEl.querySelector('#tour-btn-next');
      if (nextBtn && typeof nextBtn.focus === 'function') {
        nextBtn.focus({ preventScroll: true });
      }
    });
  }

  function nextStep() {
    if (!active) return;
    if (currentStep >= TOUR_STEPS.length - 1) {
      stopTour(true);
      App.UI.showToast('Keşif turu tamamlandı! Araçlar içinden istediğin zaman tekrar açabilirsin.');
      return;
    }
    currentStep += 1;
    renderCurrentStep(true);
  }

  function prevStep() {
    if (!active || currentStep <= 0) return;
    currentStep -= 1;
    renderCurrentStep(true);
  }

  function stopTour(markDone) {
    active = false;
    if (repositionTimer) {
      clearTimeout(repositionTimer);
      repositionTimer = null;
    }
    if (rootEl && rootEl.parentNode) {
      rootEl.parentNode.removeChild(rootEl);
    }
    rootEl = null;
    ringEl = null;
    popEl = null;
    if (markDone) markTourCompleted();
    if (previousFocusEl && document.body.contains(previousFocusEl)) {
      previousFocusEl.focus({ preventScroll: true });
    }
    previousFocusEl = null;
  }

  function getTourState() {
    return {
      active,
      currentStep,
      totalSteps: TOUR_STEPS.length,
      stepId: active && TOUR_STEPS[currentStep] ? TOUR_STEPS[currentStep].id : null,
      offerVisible: Boolean(offerEl && document.body.contains(offerEl)),
    };
  }

  function initGuidedTour(ctx) {
    if (ctx && typeof ctx.navigateTab === 'function') {
      navigateTabFn = ctx.navigateTab;
    }
    bindGlobalListeners();
  }

  App.Features = App.Features || {};
  App.Features.GuidedTour = {
    initGuidedTour,
    showTourOffer,
    dismissTourOffer,
    startTour,
    stopTour,
    nextStep,
    prevStep,
    getTourState,
    reposition: positionSpotlightAndPopover,
  };
})(window);
