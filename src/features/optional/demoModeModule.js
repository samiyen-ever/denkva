/* ==========================================================================
   MaaşAkışı - Sıfır Riskli Demo Modu & 20 Saniyelik İlk Açılış Kurulumu
   Gerçek veriler Demo'ya girmeden önce ayrı bir güvenlik anahtarına yedeklenir.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const STORAGE_KEY = 'maas_akisi_v1';
  const PRE_DEMO_BACKUP_KEY = 'maas_akisi_pre_demo_backup';
  const DEMO_ACTIVE_KEY = 'maas_akisi_demo_active';
  const ONBOARDING_DONE_KEY = 'maas_akisi_onboarding_done';
  const EMPTY_SENTINEL = '__MAAS_AKISI_EMPTY__';

  function isDemoMode() {
    try {
      return global.localStorage.getItem(DEMO_ACTIVE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function buildMonthKeyOffset(offset) {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function buildIsoDaysAgo(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getLocale = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');

  function buildRichDemoState() {
    const cur = App.Store.getState();
    const base = App.Defaults.createInitialState();
    const today = App.Utils.getTodayIso();
    const now = new Date();
    const locale = getLocale();
    const m1Label = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
      new Date(now.getFullYear(), now.getMonth() - 1, 1)
    );
    const m2Label = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
      new Date(now.getFullYear(), now.getMonth() - 2, 1)
    );

    const expRentTitle = tt('demo.expRent');
    const expBillsTitle = tt('demo.expBills');
    const catRent = tt('demo.catRent');
    const catMarket = tt('demo.catMarket');
    const catBills = tt('demo.catBills');
    const catTransit = tt('demo.catTransit');
    const catFood = tt('demo.catFood');
    const catSavings = tt('demo.catSavings');

    const m1CatTotals = {};
    m1CatTotals[catRent] = 18500;
    m1CatTotals[catMarket] = 8400;
    m1CatTotals[catBills] = 2600;
    m1CatTotals[catTransit] = 2900;
    m1CatTotals[catFood] = 3400;
    m1CatTotals[catSavings] = 6000;

    const m2CatTotals = {};
    m2CatTotals[catRent] = 18500;
    m2CatTotals[catMarket] = 7100;
    m2CatTotals[catBills] = 2250;
    m2CatTotals[catTransit] = 2450;
    m2CatTotals[catFood] = 3900;
    m2CatTotals[catSavings] = 5000;

    const m1Baselines = {};
    m1Baselines[expBillsTitle] = 1850;
    m1Baselines[expRentTitle] = 18500;

    return {
      ...base,
      theme: cur.theme,
      themeId: cur.themeId,
      fxIntensity: cur.fxIntensity,
      glassDepth: cur.glassDepth || 'balanced',
      budgetPulseLight: Boolean(cur.budgetPulseLight),
      currency: cur.currency || 'TRY',
      rates: { ...base.rates, ...(cur.rates || {}) },
      payday: 15,
      incomeMode: 'items',
      singleIncomeTry: 58000,
      incomeItems: [
        {
          id: 'demo_inc_1',
          title: tt('demo.incPrimary'),
          amountType: 'fixed',
          amountTry: 58000,
          minAmountTry: 0,
          maxAmountTry: 0,
          frequency: 'monthly',
          dayOfMonth: 15,
          anchorDate: today,
          weekendRule: 'prev_friday',
          status: 'received',
          isPrimary: true,
        },
        {
          id: 'demo_inc_2',
          title: tt('demo.incFreelance'),
          amountType: 'variable',
          amountTry: 9500,
          minAmountTry: 7500,
          maxAmountTry: 12000,
          frequency: 'monthly',
          dayOfMonth: 25,
          anchorDate: today,
          weekendRule: 'next_monday',
          status: 'expected',
          isPrimary: false,
        },
      ],
      expenses: [
        { id: 'demo_exp_1', title: expRentTitle, amountTry: 18500, categoryId: 'cat_kira', date: buildIsoDaysAgo(8), note: tt('demo.expRentNote'), tagId: 'tag_zorunlu', status: 'paid', priority: 'critical', accountId: 'demo_acc_bank', isRecurring: true },
        { id: 'demo_exp_2', title: tt('demo.expGrocery1'), amountTry: 4650, categoryId: 'cat_market', date: buildIsoDaysAgo(5), note: tt('demo.expGrocery1Note'), tagId: 'tag_zorunlu', status: 'paid', priority: 'critical', accountId: 'demo_acc_cc' },
        { id: 'demo_exp_3', title: expBillsTitle, amountTry: 2250, categoryId: 'cat_fatura', date: buildIsoDaysAgo(0), note: tt('demo.expBillsNote'), tagId: 'tag_zorunlu', status: 'upcoming', priority: 'critical', accountId: '', isRecurring: true },
        { id: 'demo_exp_4', title: tt('demo.expFuel'), amountTry: 2400, categoryId: 'cat_ulasim', date: buildIsoDaysAgo(3), note: '', tagId: 'tag_zorunlu', status: 'paid', priority: 'flexible', accountId: 'demo_acc_cc' },
        { id: 'demo_exp_5', title: tt('demo.expDinner'), amountTry: 640, categoryId: 'cat_yemek', date: buildIsoDaysAgo(2), note: '', tagId: 'tag_keyfi', status: 'paid', priority: 'flexible', accountId: 'demo_acc_cc' },
        { id: 'demo_exp_6', title: tt('demo.expCoffee'), amountTry: 215, categoryId: 'cat_yemek', date: buildIsoDaysAgo(1), note: '', tagId: 'tag_keyfi', status: 'paid', priority: 'flexible', accountId: 'demo_acc_cash' },
        { id: 'demo_exp_7', title: tt('demo.expGrocery2'), amountTry: 1380, categoryId: 'cat_market', date: buildIsoDaysAgo(1), note: '', tagId: 'tag_zorunlu', status: 'paid', priority: 'critical', accountId: 'demo_acc_bank' },
        { id: 'demo_exp_8', title: tt('demo.expInvest'), amountTry: 6500, categoryId: 'cat_birikim', date: buildIsoDaysAgo(6), note: tt('demo.expInvestNote'), tagId: 'tag_planli', status: 'paid', priority: 'flexible', accountId: 'demo_acc_bank' },
        { id: 'demo_exp_cc_inst', title: tt('demo.expPhone'), amountTry: 2000, categoryId: 'cat_diger', date: buildIsoDaysAgo(4), note: tt('demo.expPhoneNote'), tagId: 'tag_planli', status: 'paid', priority: 'flexible', accountId: 'demo_acc_cc', wasCreditCard: true, cardInstallmentId: 'demo_cci_1', installmentNumber: 3, installmentCount: 6 },
      ],
      subscriptions: [
        { id: 'demo_sub_1', templateId: 'tpl_spotify', name: 'Spotify', amountTry: 59.99, billingCycle: 'monthly', renewalDay: 6, renewalMonth: 1, active: true, paymentStatus: 'paid', priority: 'flexible', color: '#1db954', short: 'SP' },
        { id: 'demo_sub_2', templateId: 'tpl_youtube', name: 'YouTube Premium', amountTry: 79.99, previousAmountTry: null, lastAmountChangeAt: null, billingCycle: 'monthly', renewalDay: 19, renewalMonth: 1, active: true, paymentStatus: 'upcoming', priority: 'flexible', color: '#ff0000', short: 'YT' },
        { id: 'demo_sub_3', templateId: 'tpl_netflix', name: 'Netflix', amountTry: 199.99, previousAmountTry: 149.99, lastAmountChangeAt: buildIsoDaysAgo(3), billingCycle: 'monthly', renewalDay: 24, renewalMonth: 1, active: true, paymentStatus: 'upcoming', priority: 'flexible', color: '#e50914', short: 'NF' },
        { id: 'demo_sub_4', templateId: 'tpl_google_one', name: 'Google One', amountTry: 499.99, billingCycle: 'yearly', renewalDay: 12, renewalMonth: now.getMonth() + 1, active: true, paymentStatus: 'paid', priority: 'flexible', color: '#4285f4', short: 'G1' },
      ],
      installments: [
        { id: 'demo_inst_1', title: tt('demo.instDues'), type: 'fixed', monthlyAmountTry: 1450, totalMonths: 0, remainingMonths: 0, dueDay: 10, active: true, paymentStatus: 'paid', priority: 'critical' },
        { id: 'demo_inst_2', title: tt('demo.instHeadphones'), type: 'installment', monthlyAmountTry: 1650, totalMonths: 6, remainingMonths: 1, dueDay: 22, active: true, paymentStatus: 'upcoming', priority: 'critical' },
        { id: 'demo_inst_3', title: tt('demo.instSofa'), type: 'installment', monthlyAmountTry: 3200, totalMonths: 9, remainingMonths: 4, dueDay: 26, active: true, paymentStatus: 'upcoming', priority: 'critical' },
      ],
      buffer: {
        balanceTry: 18500,
        periodNetTry: 2500,
        assetType: 'TRY',
        assetAmount: 0,
        history: [
          { id: 'demo_buf_1', type: 'deposit', amountTry: 2500, note: tt('demo.bufNote'), date: buildIsoDaysAgo(4) },
        ],
      },
      goals: [
        {
          id: 'demo_goal_1',
          title: tt('demo.goalGold'),
          targetTry: 30000,
          savedTry: 4.5 * (Number(cur.rates && cur.rates.GOLD) || base.rates.GOLD),
          assetType: 'GOLD',
          assetAmount: 4.5,
          targetDate: buildMonthKeyOffset(6) + '-15',
          icon: '🛡️',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'demo_goal_2',
          title: tt('demo.goalLaptop'),
          targetTry: 42000,
          savedTry: 350 * (Number(cur.rates && cur.rates.USD) || base.rates.USD),
          assetType: 'USD',
          assetAmount: 350,
          targetDate: buildMonthKeyOffset(5) + '-01',
          icon: '💻',
          createdAt: new Date().toISOString(),
        },
      ],
      debts: [
        {
          id: 'demo_debt_1',
          title: tt('demo.debtCard'),
          debtType: 'credit_card',
          remainingTry: 14500,
          monthlyPlannedTry: 3500,
          monthlyInterestPct: 4.25,
          dueDay: 21,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'demo_debt_2',
          title: tt('demo.debtLoan'),
          debtType: 'loan',
          remainingTry: 36000,
          monthlyPlannedTry: 4800,
          monthlyInterestPct: 2.8,
          dueDay: 18,
          createdAt: new Date().toISOString(),
        },
      ],
      accounts: [
        {
          id: 'demo_acc_bank',
          type: 'bank',
          name: tt('demo.accBank'),
          balanceTry: 34500,
          assetType: 'TRY',
          assetAmount: 0,
          limitTry: 0,
          statementDay: 1,
          dueDay: 11,
          debtTry: 0,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'demo_acc_cash',
          type: 'cash',
          name: tt('demo.accCash'),
          balanceTry: 3250,
          assetType: 'TRY',
          assetAmount: 0,
          limitTry: 0,
          statementDay: 1,
          dueDay: 11,
          debtTry: 0,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'demo_acc_gold',
          type: 'investment',
          name: tt('demo.accGold'),
          balanceTry: 6.5 * (Number(cur.rates && cur.rates.GOLD) || base.rates.GOLD),
          assetType: 'GOLD',
          assetAmount: 6.5,
          costBasisTry: 18500,
          limitTry: 0,
          statementDay: 1,
          dueDay: 11,
          debtTry: 0,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'demo_acc_cc',
          type: 'credit_card',
          name: tt('demo.accCard'),
          balanceTry: 0,
          assetType: 'TRY',
          assetAmount: 0,
          limitTry: 65000,
          statementDay: 14,
          dueDay: 24,
          debtTry: 9400,
          billedDebtTry: 4400,
          createdAt: new Date().toISOString(),
        },
      ],
      cardInstallments: [
        {
          id: 'demo_cci_1',
          accountId: 'demo_acc_cc',
          title: tt('demo.expPhone'),
          categoryId: 'cat_diger',
          tagId: 'tag_planli',
          note: '',
          priority: 'flexible',
          totalAmountTry: 12000,
          installmentCount: 6,
          currentInstallment: 3,
          remainingInstallments: 3,
          monthlyAmountTry: 2000,
          startPeriod: buildMonthKeyOffset(-2),
          currentExpenseId: 'demo_exp_cc_inst',
          createdAt: new Date().toISOString(),
        },
      ],
      receivables: [
        {
          id: 'demo_rec_1',
          title: tt('demo.recFriend'),
          amountTry: 2400,
          expectedDate: buildMonthKeyOffset(0) + '-28',
          status: 'open',
          collectedAt: '',
          collectedAccountId: '',
          createdAt: new Date().toISOString(),
        },
      ],
      netWorthIncludeJars: true,
      categoryLimits: {
        cat_market: 7000, // Demo harcaması 6.030 TL -> %86 (sınıra yakın uyarı)
        cat_yemek: 750, // Demo harcaması 855 TL -> %114 (limit aşıldı)
      },
      lifeEvents: [
        { id: 'demo_ev_1', title: tt('demo.evRaise'), monthKey: buildMonthKeyOffset(2), mode: 'income_pct', value: 20, createdAt: new Date().toISOString() },
        { id: 'demo_ev_2', title: tt('demo.evVacation'), monthKey: buildMonthKeyOffset(6), mode: 'once_amount', value: -18000, createdAt: new Date().toISOString() },
      ],
      periodHistory: [
        {
          id: 'demo_per_1',
          label: m1Label,
          closedAt: buildIsoDaysAgo(28),
          totalIncomeTry: 64000,
          receivedIncomeTry: 64000,
          expectedIncomeTry: 0,
          incomeRealizationPct: 100,
          totalExpensesTry: 44800,
          paidTry: 44800,
          upcomingTry: 0,
          paymentRealizationPct: 100,
          plannedPct: 16,
          discretionaryPct: 14,
          essentialPct: 70,
          topCategoryName: catRent,
          topCategoryAmountTry: 18500,
          topCategoryPct: 29,
          categoryTotalsTry: m1CatTotals,
          itemBaselinesTry: m1Baselines,
          smallLeakTotalTry: 1850,
          smallLeakCount: 9,
          topLeakTitle: tt('demo.topLeakCoffee'),
          bufferBalanceTry: 16000,
          bufferPeriodNetTry: 3000,
          netChangeTry: 19200,
          netWorthTry: 39500,
        },
        {
          id: 'demo_per_2',
          label: m2Label,
          closedAt: buildIsoDaysAgo(58),
          totalIncomeTry: 61000,
          receivedIncomeTry: 61000,
          expectedIncomeTry: 0,
          incomeRealizationPct: 100,
          totalExpensesTry: 41200,
          paidTry: 41200,
          upcomingTry: 0,
          paymentRealizationPct: 100,
          plannedPct: 14,
          discretionaryPct: 19,
          essentialPct: 67,
          topCategoryName: catRent,
          topCategoryAmountTry: 18500,
          topCategoryPct: 30,
          categoryTotalsTry: m2CatTotals,
          smallLeakTotalTry: 2350,
          smallLeakCount: 11,
          topLeakTitle: tt('demo.topLeakCoffee'),
          bufferBalanceTry: 13000,
          bufferPeriodNetTry: 2000,
          netChangeTry: 19800,
          netWorthTry: 26800,
        },
      ],
      modules: {
        ...base.modules,
        installments: true,
        projection: true,
      },
    };
  }

  function enterDemoMode() {
    try {
      // Gerçek veriyi yalnızca Demo henüz aktif değilse güvenli anahtara kopyala (asla ezme!)
      if (!isDemoMode()) {
        const rawReal = global.localStorage.getItem(STORAGE_KEY);
        global.localStorage.setItem(PRE_DEMO_BACKUP_KEY, rawReal !== null ? rawReal : EMPTY_SENTINEL);
        global.localStorage.setItem(DEMO_ACTIVE_KEY, '1');
      }
      global.localStorage.setItem(ONBOARDING_DONE_KEY, '1');
      if (App.Features.OnboardingWizard && App.Features.OnboardingWizard.setFlags) {
        App.Features.OnboardingWizard.setFlags({ onboardingCompleted: true });
      }
    } catch (e) {
      App.UI.showToast(tt('demo.toastStorageRestricted'));
      return false;
    }

    const demoState = buildRichDemoState();
    App.Store.replaceStateDirect(demoState);
    syncDemoBanner();
    App.UI.showToast(tt('demo.toastEntered'));
    return true;
  }

  function exitDemoMode() {
    let rawBackup = null;
    try {
      rawBackup = global.localStorage.getItem(PRE_DEMO_BACKUP_KEY);
      global.localStorage.removeItem(PRE_DEMO_BACKUP_KEY);
      global.localStorage.removeItem(DEMO_ACTIVE_KEY);
    } catch (e) {
      // ignore
    }

    if (!rawBackup || rawBackup === EMPTY_SENTINEL) {
      App.Store.resetAllData();
    } else {
      try {
        const parsed = JSON.parse(rawBackup);
        App.Store.replaceStateDirect(parsed);
      } catch (e) {
        App.Store.resetAllData();
      }
    }

    syncDemoBanner();
    App.UI.showToast(tt('demo.toastExited'));
  }

  function syncDemoBanner() {
    const banner = document.getElementById('demo-mode-banner');
    if (!banner) return;
    const active = isDemoMode();
    banner.classList.toggle('hidden', !active);
    const exitBtn = document.getElementById('demo-exit-banner-btn');
    if (exitBtn && !exitBtn.dataset.bound) {
      exitBtn.dataset.bound = '1';
      exitBtn.addEventListener('click', exitDemoMode);
    }
  }

  function isTrulyEmptyState(state) {
    if (App.Features.OnboardingWizard && App.Features.OnboardingWizard.hasExistingUserData) {
      return !App.Features.OnboardingWizard.hasExistingUserData(state);
    }
    if (!state) return true;
    const hasIncome =
      (Number(state.singleIncomeTry) || 0) > 0 ||
      (state.incomeItems || []).some((i) => i && (Number(i.amountTry) || 0) > 0);
    const hasExpenses = (state.expenses || []).length > 0;
    const hasSubs = (state.subscriptions || []).length > 0;
    const hasHistory = (state.periodHistory || []).length > 0;
    const hasGoalsOrDebts = (state.goals || []).length > 0 || (state.debts || []).length > 0;
    const hasAccounts = (state.accounts || []).length > 0;
    const hasBuffer = (Number(state.buffer && state.buffer.balanceTry) || 0) > 0;
    return !hasIncome && !hasExpenses && !hasSubs && !hasHistory && !hasGoalsOrDebts && !hasAccounts && !hasBuffer;
  }

  function maybeOpenOnboarding() {
    if (App.Features.OnboardingWizard && App.Features.OnboardingWizard.maybeAutoOpen) {
      return App.Features.OnboardingWizard.maybeAutoOpen();
    }
    return false;
  }

  if (App.I18n && App.I18n.subscribe) {
    App.I18n.subscribe(() => {
      if (isDemoMode()) {
        const cur = App.Store.getState();
        const fresh = buildRichDemoState();
        // Kullanıcının Demo içinde seçtiği para birimi, tema ve odak görünümünü koru
        fresh.currency = cur.currency;
        fresh.theme = cur.theme;
        fresh.themeId = cur.themeId;
        fresh.focusView = cur.focusView;
        App.Store.replaceStateDirect(fresh);
        syncDemoBanner();
      }
    });
  }

  App.Features = App.Features || {};
  App.Features.DemoMode = {
    isDemoMode,
    enterDemoMode,
    exitDemoMode,
    syncDemoBanner,
    maybeOpenOnboarding,
  };
})(window);
