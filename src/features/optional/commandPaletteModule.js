/* ==========================================================================
   MaaşAkışı - Faz 11: Masaüstü Komut Paleti (Ctrl+K / Cmd+K)
   Hızlı Aksiyonlar · Sekme Geçişleri · Canlı Kayıt Arama (Klavye + Göz Modu)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  let isOpen = false;
  let queryText = '';
  let activeIndex = 0;
  let previousFocusEl = null;
  let navigateFn = null;
  let renderMainFn = null;
  let initialized = false;

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getLocale = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');
  const tCat = (c) => (c ? (App.I18n ? App.I18n.translateCategoryName(c) : c.name) : '');

  function normTr(str) {
    return String(str || '').toLocaleLowerCase(getLocale()).trim();
  }

  function syncPaletteChrome(backdrop) {
    if (!backdrop) return;
    backdrop.setAttribute('aria-label', tt('cmd.ariaLabel'));
    const inputEl = backdrop.querySelector('#cmd-palette-input');
    if (inputEl) inputEl.setAttribute('placeholder', tt('cmd.searchPlaceholder'));
    const footerEl = backdrop.querySelector('.cmd-palette-footer');
    if (footerEl) {
      footerEl.innerHTML = `
        <span><kbd class="cmd-kbd">↑</kbd> <kbd class="cmd-kbd">↓</kbd> ${App.Utils.escapeHtml(tt('cmd.footerSelect'))}</span>
        <span><kbd class="cmd-kbd">Enter</kbd> ${App.Utils.escapeHtml(tt('cmd.footerRun'))}</span>
        <span><kbd class="cmd-kbd">Esc</kbd> ${App.Utils.escapeHtml(tt('cmd.footerClose'))}</span>
      `;
    }
  }

  function ensurePaletteDom() {
    let backdrop = document.getElementById('cmd-palette-backdrop');
    if (backdrop) {
      syncPaletteChrome(backdrop);
      return backdrop;
    }

    backdrop = document.createElement('div');
    backdrop.id = 'cmd-palette-backdrop';
    backdrop.className = 'cmd-palette-backdrop hidden';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', tt('cmd.ariaLabel'));
    backdrop.innerHTML = `
      <div class="cmd-palette-panel">
        <div class="cmd-palette-search-row">
          <span class="cmd-palette-search-ico" aria-hidden="true">⌘</span>
          <input
            id="cmd-palette-input"
            class="cmd-palette-input"
            type="text"
            autocomplete="off"
            placeholder=""
          />
          <kbd class="cmd-kbd">Esc</kbd>
        </div>
        <div id="cmd-palette-results" class="cmd-palette-results" role="listbox"></div>
        <div class="cmd-palette-footer"></div>
      </div>
    `;
    document.body.appendChild(backdrop);
    syncPaletteChrome(backdrop);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closePalette();
    });

    const inputEl = backdrop.querySelector('#cmd-palette-input');
    inputEl.addEventListener('input', () => {
      queryText = inputEl.value;
      activeIndex = 0;
      renderResults();
    });

    inputEl.addEventListener('keydown', (e) => {
      const items = getFilteredItems();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (items.length > 0) {
          activeIndex = (activeIndex + 1) % items.length;
          renderResults();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (items.length > 0) {
          activeIndex = (activeIndex - 1 + items.length) % items.length;
          renderResults();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = items[activeIndex];
        if (chosen && typeof chosen.run === 'function') {
          closePalette(true);
          chosen.run();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePalette();
      }
    });

    return backdrop;
  }

  function buildAllItems() {
    const state = App.Store.getState();
    const { formatMoney } = App.Utils;
    const isPriv = App.Utils.isPrivacyMode && App.Utils.isPrivacyMode();
    const isDemo = Boolean(App.Features.DemoMode && App.Features.DemoMode.isDemoMode());
    const isWorkHours = Boolean(state.workHours && state.workHours.enabled);
    const hasByokKey = Boolean(state.aiConfig && String(state.aiConfig.apiKey || '').trim());

    const goTab = (tab, focus) => {
      if (typeof navigateFn === 'function') {
        navigateFn(tab, focus);
      } else if (tab === 'overview' && focus) {
        App.Store.setFocusView(focus);
      }
    };

    const groupActions = tt('cmd.groupActions');
    const groupTabs = tt('cmd.groupTabs');
    const groupRecords = tt('cmd.groupRecords');

    const actions = [
      {
        id: 'act_add_exp',
        group: groupActions,
        icon: '➕',
        title: tt('cmd.actAddExpTitle'),
        subtitle: tt('cmd.actAddExpSub'),
        keywords: tt('cmd.actAddExpKw'),
        run: () => {
          if (App.Features.Expenses && App.Features.Expenses.openExpenseModal) {
            App.Features.Expenses.openExpenseModal(null);
          }
        },
      },
      {
        id: 'act_import_stmt',
        group: groupActions,
        icon: '📄',
        title: tt('cmd.actImportStmtTitle'),
        subtitle: tt('cmd.actImportStmtSub'),
        keywords: tt('cmd.actImportStmtKw'),
        run: () => {
          if (App.Features.StatementImport) {
            App.Features.StatementImport.openStatementImportModal();
          }
        },
      },
      {
        id: 'act_refresh_rates',
        group: groupActions,
        icon: '💱',
        title: tt('cmd.actRefreshRatesTitle'),
        subtitle: tt('cmd.actRefreshRatesSub'),
        keywords: tt('cmd.actRefreshRatesKw'),
        run: async () => {
          if (App.RatesService && App.RatesService.fetchLiveRates) {
            App.UI.showToast(tt('cmd.toastRefreshingRates'));
            const curGold = Number(state.rates && state.rates.GOLD) || App.Defaults.DEFAULT_RATES.GOLD;
            const res = await App.RatesService.fetchLiveRates(curGold);
            if (res.ok && res.rates) {
              App.Store.setRates(res.rates.USD, res.rates.EUR, res.rates.GOLD, {
                source: 'live',
                lastUpdatedAt: res.fetchedAt,
                skipDirty: true,
              });
              App.UI.showToast(tt('cmd.toastRatesUpdated', { usd: res.rates.USD, eur: res.rates.EUR }));
              return;
            }
          }
          if (App.Features.CurrencyModal) {
            App.Features.CurrencyModal.openCurrencyRateModal();
          }
        },
      },
      {
        id: 'act_print_report',
        group: groupActions,
        icon: '📄',
        title: tt('cmd.actPrintReportTitle'),
        subtitle: tt('cmd.actPrintReportSub'),
        keywords: tt('cmd.actPrintReportKw'),
        run: () => {
          if (App.PrintReport && App.PrintReport.printActivePeriodReport) {
            App.PrintReport.printActivePeriodReport();
          }
        },
      },
      {
        id: 'act_pin_settings',
        group: groupActions,
        icon: '🔐',
        title: tt('cmd.actPinSettingsTitle'),
        subtitle: tt('cmd.actPinSettingsSub'),
        keywords: tt('cmd.actPinSettingsKw'),
        run: () => {
          if (App.Features.PinLock && App.Features.PinLock.openPinSettingsModal) {
            App.Features.PinLock.openPinSettingsModal();
          }
        },
      },
      {
        id: 'act_onboarding_wizard',
        group: groupActions,
        icon: '✨',
        title: tt('cmd.actOnbTitle'),
        subtitle: tt('cmd.actOnbSub'),
        keywords: tt('cmd.actOnbKw'),
        run: () => {
          if (App.Features.OnboardingWizard && App.Features.OnboardingWizard.openWizard) {
            App.Features.OnboardingWizard.openWizard({ force: true });
          }
        },
      },
      {
        id: 'act_guided_tour',
        group: groupActions,
        icon: '🧭',
        title: tt('cmd.actTourTitle'),
        subtitle: tt('cmd.actTourSub'),
        keywords: tt('cmd.actTourKw'),
        run: () => {
          if (App.Features.GuidedTour && App.Features.GuidedTour.startTour) {
            App.Features.GuidedTour.startTour();
          }
        },
      },
      {
        id: 'act_appearance_studio',
        group: groupActions,
        icon: '🎨',
        title: tt('cmd.actThemeTitle'),
        subtitle: tt('cmd.actThemeSub'),
        keywords: tt('cmd.actThemeKw'),
        run: () => {
          if (App.Features.ThemeGallery && App.Features.ThemeGallery.openThemeGalleryModal) {
            App.Features.ThemeGallery.openThemeGalleryModal();
          }
        },
      },
      {
        id: 'act_privacy',
        group: groupActions,
        icon: isPriv ? '👁️' : '🙈',
        title: isPriv ? tt('cmd.actPrivacyOffTitle') : tt('cmd.actPrivacyOnTitle'),
        subtitle: isPriv ? tt('cmd.actPrivacyOffSub') : tt('cmd.actPrivacyOnSub'),
        keywords: tt('cmd.actPrivacyKw'),
        run: () => {
          const next = App.Utils.setPrivacyMode(!App.Utils.isPrivacyMode());
          if (typeof renderMainFn === 'function') renderMainFn();
          App.UI.showToast(next ? tt('cmd.toastPrivacyOn') : tt('cmd.toastPrivacyOff'));
        },
      },
      {
        id: 'act_work_hours',
        group: groupActions,
        icon: '⏱️',
        title: isWorkHours ? tt('cmd.actWorkOffTitle') : tt('cmd.actWorkOnTitle'),
        subtitle: tt('cmd.actWorkSub', { hours: (state.workHours && state.workHours.monthlyHours) || 180 }),
        keywords: tt('cmd.actWorkKw'),
        run: () => {
          App.Store.setWorkHoursConfig({ enabled: !isWorkHours });
          App.UI.showToast(!isWorkHours ? tt('cmd.toastWorkOn') : tt('cmd.toastWorkOff'));
        },
      },
      {
        id: 'act_cat_limits',
        group: groupActions,
        icon: '🎯',
        title: tt('cmd.actCatLimitsTitle'),
        subtitle: tt('cmd.actCatLimitsSub'),
        keywords: tt('cmd.actCatLimitsKw'),
        run: () => {
          if (App.Features.Expenses && App.Features.Expenses.openCategoryLimitsModal) {
            App.Features.Expenses.openCategoryLimitsModal();
          }
        },
      },
      {
        id: 'act_excel',
        group: groupActions,
        icon: '📊',
        title: tt('cmd.actExcelTitle'),
        subtitle: tt('cmd.actExcelSub'),
        keywords: tt('cmd.actExcelKw'),
        run: async () => {
          if (App.ExcelExport && App.ExcelExport.exportReport) {
            try {
              App.UI.showToast(tt('cmd.toastExcelPreparing'));
              const fn = await App.ExcelExport.exportReport();
              App.UI.showToast(tt('cmd.toastExcelDone', { file: fn }));
            } catch (err) {
              App.UI.showToast((err && err.message) || tt('cmd.toastExcelFail'));
            }
          }
        },
      },
      {
        id: 'act_json_backup',
        group: groupActions,
        icon: '💾',
        title: tt('cmd.actJsonTitle'),
        subtitle: tt('cmd.actJsonSub'),
        keywords: tt('cmd.actJsonKw'),
        run: () => {
          if (App.Backup && App.Backup.exportJson) {
            App.Backup.exportJson();
            App.UI.showToast(tt('cmd.toastJsonDone'));
          }
        },
      },
      {
        id: 'act_vault_backup',
        group: groupActions,
        icon: '🔐',
        title: tt('cmd.actVaultTitle'),
        subtitle: tt('cmd.actVaultSub'),
        keywords: tt('cmd.actVaultKw'),
        run: () => {
          if (App.CryptoBackup && App.CryptoBackup.openExportEncryptedModal) {
            App.CryptoBackup.openExportEncryptedModal();
          }
        },
      },
      {
        id: 'act_export_ics',
        group: groupActions,
        icon: '📅',
        title: tt('cmd.actIcsTitle'),
        subtitle: tt('cmd.actIcsSub'),
        keywords: tt('cmd.actIcsKw'),
        run: () => {
          if (App.CalendarExport && App.CalendarExport.exportUpcomingPaymentsIcs) {
            const res = App.CalendarExport.exportUpcomingPaymentsIcs();
            if (res && res.ok) {
              App.UI.showToast(tt('cmd.toastIcsDone', { count: res.count }));
            } else {
              App.UI.showToast((res && res.error) || tt('cmd.toastIcsEmpty'));
            }
          }
        },
      },
      {
        id: 'act_wrapped',
        group: groupActions,
        icon: '🎬',
        title: tt('cmd.actWrappedTitle'),
        subtitle: tt('cmd.actWrappedSub'),
        keywords: tt('cmd.actWrappedKw'),
        run: () => {
          if (App.Features.WrappedStory && App.Features.WrappedStory.openWrappedStoryModal) {
            App.Features.WrappedStory.openWrappedStoryModal();
          }
        },
      },
      {
        id: 'act_ai',
        group: groupActions,
        icon: '✨',
        title: tt('cmd.actAiTitle'),
        subtitle: tt('cmd.actAiSub'),
        keywords: tt('cmd.actAiKw'),
        run: () => {
          const bd = document.getElementById('ai-drawer-backdrop');
          if (bd && !bd.classList.contains('hidden')) {
            if (App.Features.AiDrawer && App.Features.AiDrawer.closeAiDrawer) {
              App.Features.AiDrawer.closeAiDrawer();
            }
          } else if (App.Features.AiDrawer && App.Features.AiDrawer.openAiDrawer) {
            App.Features.AiDrawer.openAiDrawer(() => goTab('settings'));
          }
        },
      },
      {
        id: 'act_demo',
        group: groupActions,
        icon: '👀',
        title: isDemo ? tt('cmd.actDemoExitTitle') : tt('cmd.actDemoEnterTitle'),
        subtitle: isDemo ? tt('cmd.actDemoExitSub') : tt('cmd.actDemoEnterSub'),
        keywords: tt('cmd.actDemoKw'),
        run: () => {
          if (!App.Features.DemoMode) return;
          if (isDemo) {
            App.Features.DemoMode.exitDemoMode();
          } else {
            App.Features.DemoMode.enterDemoMode();
          }
        },
      },
    ];

    if (hasByokKey) {
      actions.splice(2, 0, {
        id: 'act_receipt_scan',
        group: groupActions,
        icon: '📷',
        title: tt('cmd.actReceiptTitle'),
        subtitle: tt('cmd.actReceiptSub'),
        keywords: tt('cmd.actReceiptKw'),
        run: () => {
          if (App.Features.ReceiptScanner && App.Features.ReceiptScanner.openReceiptScannerModal) {
            App.Features.ReceiptScanner.openReceiptScannerModal();
          }
        },
      });
    }

    if (App.Features.PinLock && App.Features.PinLock.isEnabled && App.Features.PinLock.isEnabled()) {
      actions.unshift({
        id: 'act_pin_lock_now',
        group: groupActions,
        icon: '🔒',
        title: tt('cmd.actLockNowTitle'),
        subtitle: tt('cmd.actLockNowSub'),
        keywords: tt('cmd.actLockNowKw'),
        run: () => {
          App.Features.PinLock.lockNow();
        },
      });
    }

    const tabs = [
      { id: 'tab_ov', group: groupTabs, icon: '🏠', title: tt('cmd.tabOvTitle'), subtitle: tt('cmd.tabOvSub'), keywords: tt('cmd.tabOvKw'), run: () => goTab('overview', 'overview') },
      { id: 'tab_today', group: groupTabs, icon: '📅', title: tt('cmd.tabTodayTitle'), subtitle: tt('cmd.tabTodaySub'), keywords: tt('cmd.tabTodayKw'), run: () => goTab('overview', 'today') },
      { id: 'tab_plan', group: groupTabs, icon: '🐷', title: tt('cmd.tabPlanTitle'), subtitle: tt('cmd.tabPlanSub'), keywords: tt('cmd.tabPlanKw'), run: () => goTab('overview', 'plan') },
      { id: 'tab_assets', group: groupTabs, icon: '💳', title: tt('cmd.tabAssetsTitle'), subtitle: tt('cmd.tabAssetsSub'), keywords: tt('cmd.tabAssetsKw'), run: () => goTab('overview', 'assets') },
      { id: 'tab_inc', group: groupTabs, icon: '📈', title: tt('cmd.tabIncTitle'), subtitle: tt('cmd.tabIncSub'), keywords: tt('cmd.tabIncKw'), run: () => goTab('income') },
      { id: 'tab_models', group: groupTabs, icon: '🎯', title: tt('cmd.tabModelsTitle'), subtitle: tt('cmd.tabModelsSub'), keywords: tt('cmd.tabModelsKw'), run: () => goTab('plans') },
      { id: 'tab_subs', group: groupTabs, icon: '🔁', title: tt('cmd.tabSubsTitle'), subtitle: tt('cmd.tabSubsSub'), keywords: tt('cmd.tabSubsKw'), run: () => goTab('subscriptions') },
      { id: 'tab_cats', group: groupTabs, icon: '🏷️', title: tt('cmd.tabCatsTitle'), subtitle: tt('cmd.tabCatsSub'), keywords: tt('cmd.tabCatsKw'), run: () => goTab('categories') },
      { id: 'tab_settings', group: groupTabs, icon: '⚙️', title: tt('cmd.tabSettingsTitle'), subtitle: tt('cmd.tabSettingsSub'), keywords: tt('cmd.tabSettingsKw'), run: () => goTab('settings') },
    ];

    const records = [];
    const q = normTr(queryText);
    if (q.length > 0) {
      // Giderler
      (state.expenses || []).forEach((exp) => {
        const cat = App.Store.getCategoryById(exp.categoryId);
        const catName = tCat(cat);
        const hay = normTr(`${exp.title} ${exp.note || ''} ${catName}`);
        if (hay.includes(q)) {
          records.push({
            id: 'rec_exp_' + exp.id,
            group: groupRecords,
            icon: '🧾',
            title: exp.title,
            subtitle: tt('cmd.recExpenseSub', { cat: catName, date: exp.date || '' }),
            rightText: '-' + formatMoney(exp.amountTry, state),
            run: () => goTab('overview', 'overview'),
          });
        }
      });

      // Abonelikler
      (state.subscriptions || []).forEach((sub) => {
        if (normTr(sub.name).includes(q)) {
          records.push({
            id: 'rec_sub_' + sub.id,
            group: groupRecords,
            icon: '🔁',
            title: sub.name,
            subtitle: tt('cmd.recSubSub', { status: sub.active ? tt('cmd.statusActive') : tt('cmd.statusInactive') }),
            rightText: formatMoney(sub.amountTry, state),
            run: () => goTab('subscriptions'),
          });
        }
      });

      // Hedef Kavanozları
      (state.goals || []).forEach((g) => {
        if (normTr(g.title).includes(q)) {
          const saved = App.Store.getGoalLiveSavedTry ? App.Store.getGoalLiveSavedTry(g, state.rates) : g.savedTry;
          records.push({
            id: 'rec_goal_' + g.id,
            group: groupRecords,
            icon: g.icon || '🎯',
            title: g.title,
            subtitle: tt('cmd.recGoalSub', { target: formatMoney(g.targetTry, state) }),
            rightText: formatMoney(saved, state),
            run: () => goTab('overview', 'plan'),
          });
        }
      });

      // Aktif Borçlar
      (state.debts || []).forEach((d) => {
        if (normTr(d.title).includes(q)) {
          records.push({
            id: 'rec_debt_' + d.id,
            group: groupRecords,
            icon: '📉',
            title: d.title,
            subtitle: tt('cmd.recDebtSub'),
            rightText: '-' + formatMoney(d.remainingTry, state),
            run: () => goTab('overview', 'plan'),
          });
        }
      });

      // Hesap & Kartlar
      const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
      (state.accounts || []).forEach((a) => {
        if (normTr(a.name).includes(q)) {
          const val =
            a.type === 'credit_card'
              ? '-' + formatMoney(a.debtTry, state)
              : formatMoney(App.Store.getAccountLiveValueTry(a, state.rates), state);
          records.push({
            id: 'rec_acc_' + a.id,
            group: groupRecords,
            icon: accIcons[a.type] || '🏦',
            title: a.name,
            subtitle: a.type === 'credit_card' ? tt('cmd.recCardSub') : tt('cmd.recAccountSub'),
            rightText: val,
            run: () => goTab('overview', 'assets'),
          });
        }
      });
    }

    return { actions, tabs, records: records.slice(0, 12) };
  }

  function getFilteredItems() {
    const q = normTr(queryText);
    const { actions, tabs, records } = buildAllItems();
    const match = (item) => {
      if (!q) return true;
      return normTr(`${item.title} ${item.subtitle || ''} ${item.keywords || ''}`).includes(q);
    };
    const filteredActions = actions.filter(match);
    const filteredTabs = tabs.filter(match);
    return [...filteredActions, ...filteredTabs, ...records];
  }

  function renderResults() {
    const listEl = document.getElementById('cmd-palette-results');
    if (!listEl) return;
    const { escapeHtml } = App.Utils;
    const items = getFilteredItems();

    if (activeIndex >= items.length) activeIndex = Math.max(0, items.length - 1);

    if (items.length === 0) {
      listEl.innerHTML = `<div class="cmd-palette-empty">${escapeHtml(tt('cmd.empty'))}</div>`;
      return;
    }

    let html = '';
    let lastGroup = '';
    items.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        html += `<div class="cmd-palette-group-lbl">${escapeHtml(item.group)}</div>`;
      }
      const isActive = idx === activeIndex;
      html += `
        <button
          type="button"
          class="cmd-palette-item ${isActive ? 'active' : ''}"
          role="option"
          aria-selected="${isActive ? 'true' : 'false'}"
          data-cmd-idx="${idx}"
        >
          <span class="cmd-item-ico" aria-hidden="true">${escapeHtml(item.icon)}</span>
          <span class="cmd-item-main">
            <strong>${escapeHtml(item.title)}</strong>
            ${item.subtitle ? `<small>${escapeHtml(item.subtitle)}</small>` : ''}
          </span>
          ${item.rightText ? `<span class="cmd-item-right">${escapeHtml(item.rightText)}</span>` : ''}
        </button>
      `;
    });

    listEl.innerHTML = html;

    listEl.querySelectorAll('[data-cmd-idx]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        activeIndex = Number(btn.dataset.cmdIdx);
        listEl.querySelectorAll('[data-cmd-idx]').forEach((el) => {
          const active = Number(el.dataset.cmdIdx) === activeIndex;
          el.classList.toggle('active', active);
          el.setAttribute('aria-selected', active ? 'true' : 'false');
        });
      });
      btn.addEventListener('click', () => {
        const chosen = items[Number(btn.dataset.cmdIdx)];
        if (chosen && typeof chosen.run === 'function') {
          closePalette(true);
          chosen.run();
        }
      });
    });

    const activeBtn = listEl.querySelector('.cmd-palette-item.active');
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ block: 'nearest' });
    }
  }

  function openPalette() {
    const backdrop = ensurePaletteDom();
    if (!isOpen) {
      previousFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    isOpen = true;
    queryText = '';
    activeIndex = 0;
    backdrop.classList.remove('hidden');

    const inputEl = backdrop.querySelector('#cmd-palette-input');
    if (inputEl) {
      inputEl.value = '';
      setTimeout(() => inputEl.focus(), 10);
    }
    renderResults();
  }

  function closePalette(skipFocusRestore) {
    const backdrop = document.getElementById('cmd-palette-backdrop');
    if (!backdrop || !isOpen) return;
    isOpen = false;
    backdrop.classList.add('hidden');

    if (!skipFocusRestore && previousFocusEl && previousFocusEl.isConnected && typeof previousFocusEl.focus === 'function') {
      previousFocusEl.focus();
    }
    previousFocusEl = null;
  }

  function togglePalette() {
    if (isOpen) closePalette();
    else openPalette();
  }

  function initCommandPalette(opts) {
    const o = opts || {};
    if (typeof o.navigateTab === 'function') navigateFn = o.navigateTab;
    if (typeof o.renderMain === 'function') renderMainFn = o.renderMain;

    if (initialized) return;
    initialized = true;

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        togglePalette();
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        closePalette();
      }
    });
  }

  App.Features = App.Features || {};
  App.Features.CommandPalette = {
    initCommandPalette,
    openPalette,
    closePalette,
    togglePalette,
    getFilteredItems,
  };
})(window);
