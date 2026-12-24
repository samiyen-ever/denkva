/* ==========================================================================
   MaaşAkışı - Ana Uygulama Başlatıcısı ve Sekme Yönetimi
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  let activeTab = 'overview'; // 'overview' | 'income' | 'categories'

  function resolveBudgetPulseLevel(state) {
    if (!state || !state.budgetPulseLight) return 'off';
    try {
      const snap = App.Hub && typeof App.Hub.getSnapshot === 'function' ? App.Hub.getSnapshot() : null;
      if (!snap || !snap.health) return 'neutral';
      if ((snap.projection && snap.projection.willRunOutEarly) || snap.health.level === 'danger') {
        return 'danger';
      }
      if (snap.health.level === 'warning') return 'warning';
      if (snap.health.level === 'good') return 'good';
      return 'neutral';
    } catch (e) {
      return 'neutral';
    }
  }

  function applyTheme(state) {
    const themeId =
      App.Defaults && App.Defaults.resolveThemeId
        ? App.Defaults.resolveThemeId(state.themeId || state.theme)
        : state.themeId || (state.theme === 'dark' ? 'velvet_night' : 'light');
    const themeMeta = (App.Defaults.THEMES || []).find((t) => t.id === themeId);
    const mode = themeMeta ? themeMeta.mode : state.theme === 'dark' ? 'dark' : 'light';
    const fxIntensity = state.fxIntensity || (state.reduceMotion ? 'static' : 'calm');
    const glassDepth = ['matte', 'balanced', 'crystal'].includes(state.glassDepth)
      ? state.glassDepth
      : 'balanced';
    const budgetPulseLight = Boolean(state.budgetPulseLight);
    const healthLevel = resolveBudgetPulseLevel(state);

    const root = document.documentElement;
    root.setAttribute('data-theme', mode);
    root.setAttribute('data-theme-id', themeId);
    root.setAttribute('data-glass-depth', glassDepth);
    root.setAttribute('data-fx-intensity', fxIntensity);
    root.setAttribute('data-reduce-motion', fxIntensity === 'static' ? 'true' : 'false');
    root.setAttribute('data-budget-pulse', healthLevel);

    if (App.AtmosphereEngine && typeof App.AtmosphereEngine.sync === 'function') {
      App.AtmosphereEngine.sync({
        themeId,
        mode,
        fxIntensity,
        glassDepth,
        budgetPulseLight,
        healthLevel,
      });
    } else if (App.ThemeFx) {
      App.ThemeFx.syncThemeFx(themeId, fxIntensity, {
        glassDepth,
        budgetPulseLight,
        healthLevel,
      });
    }

    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const themeBtn = document.getElementById('theme-toggle-btn');
    if (themeBtn) {
      themeBtn.innerHTML = App.Icons.renderIcon(mode === 'dark' ? 'sun' : 'moon', 18);
      themeBtn.title = mode === 'dark'
        ? tt('header.switchToLight')
        : tt('header.switchToDark');
      themeBtn.setAttribute('aria-label', themeBtn.title);
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const computedBg = getComputedStyle(document.documentElement).getPropertyValue('--bg-app').trim();
      const colorVal = /^#[0-9a-f]{3,8}$/i.test(computedBg)
        ? computedBg
        : mode === 'dark'
        ? '#080614'
        : '#f5f1e8';
      metaTheme.setAttribute('content', colorVal);
    }
  }

  function renderHeaderControls(state) {
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const currencyBtn = document.getElementById('currency-cycle-btn');
    const rateBtn = document.getElementById('currency-rate-btn');
    const meta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;

    if (currencyBtn) {
      const codeLabel =
        meta.code === 'TRY'
          ? App.I18n && App.I18n.getLang() === 'tr'
            ? 'TL'
            : 'TRY'
          : meta.code;
      currencyBtn.innerHTML = `
        <span>${meta.symbol} ${codeLabel}</span>
        ${App.Icons.renderIcon('chevron-right', 15)}
      `;
      currencyBtn.title = tt('header.currencyTitle');
    }

    if (rateBtn) {
      rateBtn.innerHTML = App.Icons.renderIcon('sliders', 15);
      rateBtn.title = `${tt('header.ratesTitle')} (1$=${state.rates.USD}₺, 1€=${state.rates.EUR}₺, 1₽=${state.rates.RUB || 0.36}₺)`;
    }

    const privacyBtn = document.getElementById('privacy-toggle-btn');
    if (privacyBtn) {
      const isPriv = App.Utils.isPrivacyMode && App.Utils.isPrivacyMode();
      document.documentElement.setAttribute('data-privacy', isPriv ? 'on' : 'off');
      privacyBtn.innerHTML = App.Icons.renderIcon(isPriv ? 'eye-off' : 'eye', 18);
      privacyBtn.classList.toggle('is-privacy-active', isPriv);
      privacyBtn.setAttribute('aria-pressed', isPriv ? 'true' : 'false');
      privacyBtn.title = isPriv
        ? tt('header.privacyOn')
        : tt('header.privacyOff');
      privacyBtn.setAttribute('aria-label', privacyBtn.title);
    }

    const toolsBtn = document.getElementById('tools-nav-btn');
    if (toolsBtn && App.Backup && App.Backup.getSmartBackupReminder) {
      const rem = App.Backup.getSmartBackupReminder(state);
      toolsBtn.classList.toggle('has-backup-dot', Boolean(rem.shouldNotify));
      toolsBtn.title = rem.shouldNotify
        ? tt('header.toolsBackupDue')
        : tt('header.tools');
    }

    const galleryBtn = document.getElementById('theme-gallery-open-btn');
    if (galleryBtn) {
      galleryBtn.title = tt('header.themeStudio');
      galleryBtn.setAttribute('aria-label', galleryBtn.title);
    }

    const aiBtn = document.getElementById('ai-drawer-open-btn');
    if (aiBtn) {
      aiBtn.title = tt('header.aiTitle');
    }

    const pinBtn = document.getElementById('pin-quick-lock-btn');
    if (pinBtn) {
      const pinOn = Boolean(App.Features.PinLock && App.Features.PinLock.isEnabled());
      pinBtn.classList.toggle('hidden', !pinOn);
      pinBtn.title = tt('header.pinLock');
    }
  }

  function updateNavState() {
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });
  }

  function navigateTab(tab, optionalFocus) {
    activeTab = tab;
    if (tab === 'overview' && optionalFocus) {
      App.Store.setFocusView(optionalFocus);
    }
    updateNavState();
    renderMain();
  }

  function renderMain() {
    const state = App.Store.getState();
    applyTheme(state);
    renderHeaderControls(state);

    const container = document.getElementById('app-view');
    if (!container) return;

    if (activeTab === 'income') {
      App.Features.Income.renderIncomeView(container, navigateTab);
    } else if (activeTab === 'plans') {
      App.Features.BudgetModels.renderBudgetModelsView(container);
    } else if (activeTab === 'subscriptions') {
      App.Features.Subscriptions.renderSubscriptionsView(container);
    } else if (activeTab === 'categories') {
      App.Features.Categories.renderCategoriesView(container);
    } else if (activeTab === 'settings') {
      App.Features.ToolsAndBackup.renderToolsAndBackupView(container, navigateTab);
    } else {
      App.Features.Expenses.renderExpensesView(container, navigateTab);
    }
  }

  function initStaticIcons() {
    const brandLogo = document.getElementById('brand-logo-icon');
    if (brandLogo) {
      brandLogo.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%" style="display:block;border-radius:inherit;" aria-hidden="true">' +
        '<defs>' +
        '<linearGradient id="hdr_dk_bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fcfaf5"/><stop offset="100%" stop-color="#e8e1d5"/></linearGradient>' +
        '<linearGradient id="hdr_dk_arc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>' +
        '</defs>' +
        '<rect width="512" height="512" fill="url(#hdr_dk_bg)"/>' +
        '<path d="M224 128 H266 C344 128 396 182 396 256 C396 330 344 384 266 384 H224 Z" fill="url(#hdr_dk_arc)"/>' +
        '<rect x="132" y="128" width="92" height="256" rx="18" fill="#0f172a"/>' +
        '<path d="M224 196 H262 C298 196 322 222 322 256 C322 290 298 316 262 316 H224 Z" fill="#f7f3eb"/>' +
        '<circle cx="224" cy="256" r="24" fill="#ea580c"/>' +
        '</svg>';
    }

    const toolsBtn = document.getElementById('tools-nav-btn');
    if (toolsBtn) toolsBtn.innerHTML = App.Icons.renderIcon('settings', 18);

    const galleryBtn = document.getElementById('theme-gallery-open-btn');
    if (galleryBtn) galleryBtn.innerHTML = App.Icons.renderIcon('palette', 18);

    const aiOpenBtn = document.getElementById('ai-drawer-open-btn');
    if (aiOpenBtn) aiOpenBtn.innerHTML = App.Icons.renderIcon('sparkles', 18);

    const aiCloseBtn = document.getElementById('ai-drawer-close-btn');
    if (aiCloseBtn) aiCloseBtn.innerHTML = App.Icons.renderIcon('x', 18);

    const mobileFab = document.getElementById('mobile-quick-add-fab');
    if (mobileFab) {
      mobileFab.innerHTML = App.Icons.renderIcon('plus', 22);
    }

    const modalClose = document.getElementById('modal-close-btn');
    if (modalClose) modalClose.innerHTML = App.Icons.renderIcon('x', 18);

    document.querySelectorAll('[data-nav-icon]').forEach((el) => {
      el.innerHTML = App.Icons.renderIcon(el.dataset.navIcon, 18);
    });
  }

  async function init() {
    if (App.I18n && App.I18n.init) {
      await App.I18n.init();
    }
    initStaticIcons();

    // Kompakt dil seçici (TR · EN · RU)
    document.querySelectorAll('[data-lang-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.getAttribute('data-lang-choice');
        if (App.I18n && nextLang) {
          App.I18n.setLang(nextLang);
        }
      });
    });
    if (App.I18n && App.I18n.subscribe) {
      App.I18n.subscribe(() => {
        renderMain();
      });
    }
    App.UI.initModalListeners();
    if (App.Features.AiDrawer) {
      App.Features.AiDrawer.initAiDrawerListeners();
    }
    if (App.Features.CommandPalette) {
      App.Features.CommandPalette.initCommandPalette({ navigateTab, renderMain });
    }
    if (App.Features.GuidedTour) {
      App.Features.GuidedTour.initGuidedTour({ navigateTab });
    }
    if (App.Features.OnboardingWizard) {
      App.Features.OnboardingWizard.initOnboardingWizard({ navigateTab });
    }

    const galleryBtn = document.getElementById('theme-gallery-open-btn');
    if (galleryBtn) {
      galleryBtn.addEventListener('click', () => {
        if (App.Features.ThemeGallery) App.Features.ThemeGallery.openThemeGalleryModal();
      });
    }

    const aiOpenBtn = document.getElementById('ai-drawer-open-btn');
    if (aiOpenBtn) {
      aiOpenBtn.addEventListener('click', () => {
        if (App.Features.AiDrawer) {
          App.Features.AiDrawer.openAiDrawer(() => navigateTab('settings'));
        }
      });
    }

    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const privacyBtn = document.getElementById('privacy-toggle-btn');
    if (privacyBtn) {
      privacyBtn.addEventListener('click', () => {
        const next = App.Utils.setPrivacyMode(!App.Utils.isPrivacyMode());
        renderMain();
        App.UI.showToast(next ? tt('appShell.privacyEnabledToast') : tt('appShell.privacyDisabledToast'));
      });
    }

    const pinLockBtn = document.getElementById('pin-quick-lock-btn');
    if (pinLockBtn) {
      pinLockBtn.addEventListener('click', () => {
        if (App.Features.PinLock) App.Features.PinLock.lockNow();
      });
    }

    const themeBtn = document.getElementById('theme-toggle-btn');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        App.Store.toggleTheme();
      });
    }

    const currencyBtn = document.getElementById('currency-cycle-btn');
    if (currencyBtn) {
      currencyBtn.addEventListener('click', () => {
        App.Store.cycleCurrency();
        const curr = App.Defaults.CURRENCIES[App.Store.getState().currency];
        const label = curr && curr.code === 'TRY' ? tt('appShell.currTRY') : curr ? curr.label : '';
        App.UI.showToast(tt('appShell.currencyChangedToast', { label }));
      });
    }

    const rateBtn = document.getElementById('currency-rate-btn');
    if (rateBtn) {
      rateBtn.addEventListener('click', () => {
        App.Features.CurrencyModal.openCurrencyRateModal();
      });
    }

    const mobileFab = document.getElementById('mobile-quick-add-fab');
    if (mobileFab) {
      mobileFab.addEventListener('click', () => {
        if (App.Features.Expenses && App.Features.Expenses.openExpenseModal) {
          App.Features.Expenses.openExpenseModal(null);
        }
      });
    }

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigateTab(btn.dataset.tab);
      });
    });

    App.Store.subscribe(renderMain);
    updateNavState();
    renderMain();

    if (App.Features.DemoMode) {
      App.Features.DemoMode.syncDemoBanner();
    }
    if (App.Features.OnboardingWizard) {
      App.Features.OnboardingWizard.maybeAutoOpen();
    } else if (App.Features.DemoMode) {
      App.Features.DemoMode.maybeOpenOnboarding();
    }

    if (App.PrintReport && App.PrintReport.initPrintListener) {
      App.PrintReport.initPrintListener();
    }
    if (App.Features.PinLock && App.Features.PinLock.initPinLock) {
      App.Features.PinLock.initPinLock({ onStatusChange: renderHeaderControls });
      renderHeaderControls(App.Store.getState());
    }

    if (App.RatesService && App.RatesService.maybeAutoRefreshRates) {
      App.RatesService.maybeAutoRefreshRates();
    }

    // Kurulabilir çevrimdışı PWA için Service Worker kaydı + Akıllı Güncelleme Bildirimi
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      (location.protocol === 'https:' ||
        location.hostname === 'localhost' ||
        location.hostname === '127.0.0.1')
    ) {
      let swRefreshing = false;

      function showPwaUpdateBanner(waitingWorker) {
        if (!waitingWorker) return;
        const { escapeHtml } = App.Utils;
        let banner = document.getElementById('pwa-update-banner');
        if (!banner) {
          banner = document.createElement('div');
          banner.id = 'pwa-update-banner';
          banner.className = 'pwa-update-banner';
          banner.setAttribute('role', 'status');
          banner.setAttribute('aria-live', 'polite');
          banner.innerHTML = `
            <span class="pwa-update-text">✨ ${escapeHtml(tt('appShell.pwaUpdated'))}</span>
            <div class="pwa-update-actions">
              <button type="button" id="pwa-update-reload-btn" class="btn btn-primary btn-sm">${escapeHtml(tt('appShell.pwaReload'))}</button>
              <button type="button" id="pwa-update-close-btn" class="btn-icon-sm" aria-label="${escapeHtml(tt('common.close'))}">×</button>
            </div>
          `;
          document.body.appendChild(banner);
        }
        const reloadBtn = banner.querySelector('#pwa-update-reload-btn');
        const closeBtn = banner.querySelector('#pwa-update-close-btn');
        if (reloadBtn) {
          reloadBtn.onclick = () => {
            reloadBtn.disabled = true;
            reloadBtn.textContent = tt('appShell.pwaReloading');
            waitingWorker.postMessage({ type: 'SKIP_WAITING' });
          };
        }
        if (closeBtn) {
          closeBtn.onclick = () => {
            banner.remove();
          };
        }
      }

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swRefreshing) return;
        swRefreshing = true;
        location.reload();
      });

      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) {
            showPwaUpdateBanner(reg.waiting);
          }
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                showPwaUpdateBanner(newWorker);
              }
            });
          });
        })
        .catch(() => {
          // Desteklenmeyen ortamlarda sessizce devam et
        });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
