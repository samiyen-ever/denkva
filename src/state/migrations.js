/* ==========================================================================
   MaaşAkışı - Veri Şeması Sürümleme, Güvenli Migrasyon ve Doğrulama Katmanı
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

  const CURRENT_SCHEMA_VERSION = 2;
  const PRE_MIGRATION_BACKUP_KEY = 'maas_akisi_pre_migration_backup';

  function safePosNumber(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return fallback || 0;
    return n;
  }

  function safeRate(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return n;
  }

  function clampDay(val, fallback) {
    const n = parseInt(val, 10);
    if (!Number.isFinite(n)) return fallback || 15;
    return Math.min(31, Math.max(1, n));
  }

  function sanitizeIncomeItems(items, fallbackPayday) {
    if (!Array.isArray(items)) return [];
    const defaultDay = clampDay(fallbackPayday, 15);
    const todayIso = App.Utils.getTodayIso();
    return items
      .filter((item) => item && typeof item === 'object')
      .map((item, idx) => ({
        id: String(item.id || App.Utils.createId('inc')),
        title: String(item.title || '').trim() || tt('storeMsg.defaultIncomeItem'),
        amountType: item.amountType === 'variable' ? 'variable' : 'fixed',
        amountTry: safePosNumber(item.amountTry, 0),
        minAmountTry: safePosNumber(item.minAmountTry, 0),
        maxAmountTry: safePosNumber(item.maxAmountTry, 0),
        frequency: ['monthly', 'biweekly', 'weekly', 'yearly', 'once'].includes(item.frequency)
          ? item.frequency
          : 'monthly',
        dayOfMonth: clampDay(item.dayOfMonth, defaultDay),
        anchorDate: typeof item.anchorDate === 'string' && item.anchorDate ? item.anchorDate : todayIso,
        weekendRule: ['none', 'prev_friday', 'next_monday'].includes(item.weekendRule)
          ? item.weekendRule
          : 'none',
        status: item.status === 'expected' ? 'expected' : 'received',
        isPrimary: typeof item.isPrimary === 'boolean' ? item.isPrimary : idx === 0,
        accountId: typeof item.accountId === 'string' ? item.accountId : '',
      }));
  }

  function sanitizeExpenses(list) {
    if (!Array.isArray(list)) return [];
    const needIds = App.Defaults.NEED_CATEGORY_IDS || [];
    const todayIso = App.Utils.getTodayIso();
    return list
      .filter((e) => e && typeof e === 'object')
      .map((e) => ({
        id: String(e.id || App.Utils.createId('exp')),
        title: String(e.title || '').trim() || tt('storeMsg.defaultExpenseName'),
        amountTry: safePosNumber(e.amountTry, 0),
        categoryId: String(e.categoryId || 'cat_diger'),
        date: typeof e.date === 'string' && e.date ? e.date : todayIso,
        note: typeof e.note === 'string' ? e.note : '',
        tagId: typeof e.tagId === 'string' ? e.tagId : '',
        status: e.status === 'upcoming' ? 'upcoming' : 'paid',
        priority:
          e.priority === 'critical' || e.priority === 'flexible'
            ? e.priority
            : needIds.includes(e.categoryId)
            ? 'critical'
            : 'flexible',
        accountId: typeof e.accountId === 'string' ? e.accountId : '',
        wasCreditCard: Boolean(e.wasCreditCard),
        isRecurring: Boolean(e.isRecurring),
        cardInstallmentId: typeof e.cardInstallmentId === 'string' ? e.cardInstallmentId : '',
        installmentNumber: Math.max(0, parseInt(e.installmentNumber, 10) || 0),
        installmentCount: Math.max(0, parseInt(e.installmentCount, 10) || 0),
      }));
  }

  function sanitizeSubscriptions(list) {
    if (!Array.isArray(list)) return [];
    const allowedCycles = ['monthly', 'quarterly', 'yearly'];
    const allowedStatuses = ['active', 'trial', 'paused'];
    const allowedCurr = ['TRY', 'USD', 'EUR', 'RUB'];
    return list
      .filter((s) => s && typeof s === 'object')
      .map((s) => {
        const status = allowedStatuses.includes(s.status)
          ? s.status
          : s.active === false
          ? 'paused'
          : 'active';
        const billingCycle = allowedCycles.includes(s.billingCycle) ? s.billingCycle : 'monthly';
        const nativeCurrency = allowedCurr.includes(s.nativeCurrency) ? s.nativeCurrency : 'TRY';
        const amountTry = safePosNumber(s.amountTry, 0);
        const nativeAmount =
          s.nativeAmount != null && Number(s.nativeAmount) >= 0
            ? safePosNumber(s.nativeAmount, amountTry)
            : amountTry;
        const rawShared = s.shared && typeof s.shared === 'object' ? s.shared : null;
        const shared = rawShared && rawShared.enabled
          ? {
              enabled: true,
              peopleCount: Math.max(2, Math.min(20, parseInt(rawShared.peopleCount, 10) || 2)),
              myShareTry:
                rawShared.myShareTry != null && Number(rawShared.myShareTry) >= 0
                  ? safePosNumber(rawShared.myShareTry, 0)
                  : null,
            }
          : { enabled: false, peopleCount: 2, myShareTry: null };
        const priceHistory = Array.isArray(s.priceHistory)
          ? s.priceHistory
              .filter((h) => h && typeof h === 'object' && Number(h.amountTry) >= 0)
              .slice(-12)
              .map((h) => ({
                amountTry: safePosNumber(h.amountTry, 0),
                nativeAmount: safePosNumber(h.nativeAmount, h.amountTry),
                nativeCurrency: allowedCurr.includes(h.nativeCurrency) ? h.nativeCurrency : 'TRY',
                changedAt: typeof h.changedAt === 'string' ? h.changedAt : new Date().toISOString(),
              }))
          : [];

        return {
          id: String(s.id || App.Utils.createId('sub')),
          templateId: s.templateId || null,
          name: String(s.name || '').trim() || tt('storeMsg.defaultSubName'),
          planName: typeof s.planName === 'string' ? s.planName.trim() : '',
          serviceCategory:
            typeof s.serviceCategory === 'string' && s.serviceCategory.trim()
              ? s.serviceCategory.trim()
              : 'Diğer',
          amountTry,
          nativeCurrency,
          nativeAmount,
          previousAmountTry:
            s.previousAmountTry != null && Number(s.previousAmountTry) > 0
              ? safePosNumber(s.previousAmountTry, 0)
              : null,
          lastAmountChangeAt:
            typeof s.lastAmountChangeAt === 'string' && s.lastAmountChangeAt
              ? s.lastAmountChangeAt
              : null,
          priceHistory,
          billingCycle,
          renewalMonth: Math.min(12, Math.max(1, parseInt(s.renewalMonth, 10) || new Date().getMonth() + 1)),
          renewalDay: clampDay(s.renewalDay, 1),
          status,
          active: status !== 'paused',
          trialEndDate:
            typeof s.trialEndDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.trialEndDate)
              ? s.trialEndDate
              : null,
          accountId: typeof s.accountId === 'string' && s.accountId ? s.accountId : null,
          paymentLabel: typeof s.paymentLabel === 'string' ? s.paymentLabel.trim() : '',
          shared,
          lastPaidPeriodKey:
            typeof s.lastPaidPeriodKey === 'string' && s.lastPaidPeriodKey
              ? s.lastPaidPeriodKey
              : null,
          color: typeof s.color === 'string' && s.color ? s.color : '#6366f1',
          short: typeof s.short === 'string' && s.short ? s.short : 'AB',
          paymentStatus: s.paymentStatus === 'paid' ? 'paid' : 'upcoming',
          priority: s.priority === 'critical' ? 'critical' : 'flexible',
        };
      });
  }

  function sanitizeInstallments(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((i) => i && typeof i === 'object')
      .map((i) => {
        const type = i.type === 'fixed' ? 'fixed' : 'installment';
        const totalMonths = type === 'fixed' ? 0 : Math.max(1, parseInt(i.totalMonths, 10) || 1);
        const remainingMonths =
          type === 'fixed'
            ? 0
            : Math.min(totalMonths, Math.max(0, parseInt(i.remainingMonths, 10) || 0));
        return {
          id: String(i.id || App.Utils.createId('inst')),
          title: String(i.title || '').trim() || tt('storeMsg.defaultFixedExpense'),
          monthlyAmountTry: safePosNumber(i.monthlyAmountTry, 0),
          type,
          totalMonths,
          remainingMonths,
          dueDay: clampDay(i.dueDay, 1),
          active: i.active !== false,
          paymentStatus: i.paymentStatus === 'paid' ? 'paid' : 'upcoming',
          priority: i.priority === 'flexible' ? 'flexible' : 'critical',
          accountId: typeof i.accountId === 'string' ? i.accountId : '',
        };
      });
  }

  function sanitizeCategories(list, fallbackCategories) {
    if (!Array.isArray(list) || list.length === 0) return fallbackCategories;
    const cleaned = list
      .filter((c) => c && typeof c === 'object' && typeof c.name === 'string' && c.name.trim())
      .map((c) => ({
        id: String(c.id || App.Utils.createId('cat')),
        name: c.name.trim(),
        color: typeof c.color === 'string' && c.color ? c.color : '#64748b',
        icon: typeof c.icon === 'string' && c.icon ? c.icon : 'tag',
      }));
    return cleaned.length > 0 ? cleaned : fallbackCategories;
  }

  function sanitizeCategoryLimits(rawMap) {
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return {};
    const out = {};
    Object.keys(rawMap).forEach((catId) => {
      const val = Number(rawMap[catId]);
      if (catId && Number.isFinite(val) && val > 0) {
        out[String(catId)] = val;
      }
    });
    return out;
  }

  function sanitizeGoals(rawList) {
    if (!Array.isArray(rawList)) return [];
    const validAssets = ['TRY', 'USD', 'EUR', 'GOLD'];
    return rawList
      .filter((g) => g && typeof g === 'object' && String(g.title || '').trim())
      .map((g, idx) => {
        const assetType = validAssets.includes(g.assetType) ? g.assetType : 'TRY';
        return {
          id: g.id ? String(g.id) : `goal_${Date.now()}_${idx}`,
          title: String(g.title).trim(),
          targetTry: Math.max(1, safePosNumber(g.targetTry, 1)),
          savedTry: safePosNumber(g.savedTry, 0),
          assetType,
          assetAmount: safePosNumber(g.assetAmount, 0),
          targetDate: typeof g.targetDate === 'string' ? g.targetDate : '',
          icon: typeof g.icon === 'string' && g.icon.trim() ? g.icon.trim() : '🎯',
          createdAt: typeof g.createdAt === 'string' ? g.createdAt : new Date().toISOString(),
        };
      });
  }

  function sanitizeLifeEvents(rawList) {
    if (!Array.isArray(rawList)) return [];
    const validModes = ['once_amount', 'recurring_amount', 'income_pct'];
    return rawList
      .filter((ev) => ev && typeof ev === 'object' && String(ev.title || '').trim() && typeof ev.monthKey === 'string')
      .map((ev, idx) => ({
        id: ev.id ? String(ev.id) : `ev_${Date.now()}_${idx}`,
        title: String(ev.title).trim(),
        monthKey: /^\d{4}-\d{2}$/.test(ev.monthKey) ? ev.monthKey : App.Utils.getTodayIso().slice(0, 7),
        mode: validModes.includes(ev.mode) ? ev.mode : 'once_amount',
        value: Number.isFinite(Number(ev.value)) ? Number(ev.value) : 0,
        createdAt: typeof ev.createdAt === 'string' ? ev.createdAt : new Date().toISOString(),
      }));
  }

  function sanitizeDebts(rawList) {
    if (!Array.isArray(rawList)) return [];
    const validTypes = ['credit_card', 'loan', 'personal'];
    return rawList
      .filter((d) => d && typeof d === 'object' && String(d.title || '').trim())
      .map((d, idx) => {
        const dueRaw = parseInt(d.dueDay, 10);
        return {
          id: d.id ? String(d.id) : `debt_${Date.now()}_${idx}`,
          title: String(d.title).trim(),
          debtType: validTypes.includes(d.debtType) ? d.debtType : 'credit_card',
          remainingTry: safePosNumber(d.remainingTry, 0),
          monthlyPlannedTry: safePosNumber(d.monthlyPlannedTry, 0),
          monthlyInterestPct: Math.min(100, safePosNumber(d.monthlyInterestPct, 0)),
          dueDay: Number.isFinite(dueRaw) && dueRaw >= 1 && dueRaw <= 31 ? dueRaw : null,
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
        };
      });
  }

  function sanitizeAccounts(rawList) {
    if (!Array.isArray(rawList)) return [];
    const validTypes = ['bank', 'cash', 'investment', 'credit_card'];
    const validAssets = ['TRY', 'USD', 'EUR', 'GOLD'];
    return rawList
      .filter((a) => a && typeof a === 'object' && String(a.name || '').trim())
      .map((a, idx) => {
        const type = validTypes.includes(a.type) ? a.type : 'bank';
        const assetType = type === 'investment' && validAssets.includes(a.assetType) ? a.assetType : 'TRY';
        const rawBal = Number(a.balanceTry);
        const balanceTry = Number.isFinite(rawBal) ? rawBal : 0;
        const debtTry = type === 'credit_card' ? safePosNumber(a.debtTry, 0) : 0;
        const billedDebtTry =
          type === 'credit_card' ? Math.min(debtTry, safePosNumber(a.billedDebtTry, 0)) : 0;
        return {
          id: a.id ? String(a.id) : `acc_${Date.now()}_${idx}`,
          type,
          name: String(a.name).trim(),
          balanceTry: type === 'credit_card' ? 0 : type === 'investment' ? Math.max(0, balanceTry) : balanceTry,
          assetType,
          assetAmount: type === 'investment' && assetType !== 'TRY' ? safePosNumber(a.assetAmount, 0) : 0,
          costBasisTry: type === 'investment' && assetType !== 'TRY' ? safePosNumber(a.costBasisTry, 0) : 0,
          limitTry: type === 'credit_card' ? safePosNumber(a.limitTry, 0) : 0,
          statementDay: type === 'credit_card' ? clampDay(a.statementDay, 1) : 1,
          dueDay: type === 'credit_card' ? clampDay(a.dueDay, 11) : 11,
          debtTry,
          billedDebtTry,
          createdAt: typeof a.createdAt === 'string' ? a.createdAt : new Date().toISOString(),
        };
      });
  }

  function sanitizeCardInstallments(rawList) {
    if (!Array.isArray(rawList)) return [];
    const todayPeriod = App.Utils.getTodayIso().slice(0, 7);
    return rawList
      .filter((ci) => ci && typeof ci === 'object' && String(ci.accountId || '').trim())
      .map((ci, idx) => {
        const installmentCount = Math.min(36, Math.max(2, parseInt(ci.installmentCount, 10) || 2));
        const totalAmountTry = safePosNumber(ci.totalAmountTry, 0);
        const monthlyAmountTry =
          safePosNumber(ci.monthlyAmountTry, 0) > 0
            ? safePosNumber(ci.monthlyAmountTry, 0)
            : Math.round((totalAmountTry / installmentCount) * 100) / 100;
        const currentInstallment = Math.min(
          installmentCount,
          Math.max(1, parseInt(ci.currentInstallment, 10) || 1)
        );
        const remainingInstallments =
          ci.remainingInstallments != null && Number.isFinite(Number(ci.remainingInstallments))
            ? Math.min(installmentCount - 1, Math.max(0, parseInt(ci.remainingInstallments, 10) || 0))
            : Math.max(0, installmentCount - currentInstallment);
        return {
          id: ci.id ? String(ci.id) : `cci_${Date.now()}_${idx}`,
          accountId: String(ci.accountId).trim(),
          title: String(ci.title || '').trim() || tt('storeMsg.defaultCardInstTitle'),
          categoryId: typeof ci.categoryId === 'string' && ci.categoryId ? ci.categoryId : 'cat_diger',
          tagId: typeof ci.tagId === 'string' ? ci.tagId : '',
          note: typeof ci.note === 'string' ? ci.note : '',
          priority: ci.priority === 'critical' ? 'critical' : 'flexible',
          totalAmountTry,
          installmentCount,
          currentInstallment,
          remainingInstallments,
          monthlyAmountTry,
          startPeriod:
            typeof ci.startPeriod === 'string' && /^\d{4}-\d{2}$/.test(ci.startPeriod)
              ? ci.startPeriod
              : todayPeriod,
          currentExpenseId: typeof ci.currentExpenseId === 'string' ? ci.currentExpenseId : '',
          createdAt: typeof ci.createdAt === 'string' ? ci.createdAt : new Date().toISOString(),
        };
      })
      .filter((ci) => ci.totalAmountTry > 0 && ci.monthlyAmountTry > 0);
  }

  function sanitizeReceivables(rawList) {
    if (!Array.isArray(rawList)) return [];
    return rawList
      .filter((r) => r && typeof r === 'object' && String(r.title || '').trim())
      .map((r, idx) => ({
        id: r.id ? String(r.id) : `rcv_${Date.now()}_${idx}`,
        title: String(r.title).trim(),
        amountTry: safePosNumber(r.amountTry, 0),
        expectedDate: typeof r.expectedDate === 'string' ? r.expectedDate : '',
        status: r.status === 'collected' ? 'collected' : 'open',
        collectedAt: typeof r.collectedAt === 'string' ? r.collectedAt : '',
        collectedAccountId: typeof r.collectedAccountId === 'string' ? r.collectedAccountId : '',
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      }))
      .filter((r) => r.amountTry > 0);
  }

  // Eski sürümlerden (v0 / v1) mevcut şemaya (v2) kayıpsız taşıma
  function migrateState(rawParsed, savePreBackup) {
    const fallback = App.Defaults.createInitialState();
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      return { ...fallback, schemaVersion: CURRENT_SCHEMA_VERSION, version: CURRENT_SCHEMA_VERSION };
    }

    const prevVersion = Number(rawParsed.schemaVersion || rawParsed.version || 0);
    if (savePreBackup && prevVersion > 0 && prevVersion < CURRENT_SCHEMA_VERSION) {
      try {
        if (!global.localStorage.getItem(PRE_MIGRATION_BACKUP_KEY)) {
          global.localStorage.setItem(PRE_MIGRATION_BACKUP_KEY, JSON.stringify(rawParsed));
        }
      } catch (err) {
        // Sessizce devam et
      }
    }

    const payday = clampDay(rawParsed.payday, fallback.payday);
    const candidateThemeId = rawParsed.themeId || (rawParsed.theme === 'dark' ? 'dark' : 'light');
    const resolvedThemeId = App.Defaults.resolveThemeId
      ? App.Defaults.resolveThemeId(candidateThemeId)
      : candidateThemeId === 'dark'
      ? 'velvet_night'
      : 'light';
    const themeMeta = (App.Defaults.THEMES || []).find((t) => t.id === resolvedThemeId);
    const resolvedFx = ['vivid', 'calm', 'static'].includes(rawParsed.fxIntensity)
      ? rawParsed.fxIntensity
      : rawParsed.reduceMotion
      ? 'static'
      : 'calm';
    const resolvedGlassDepth = ['matte', 'balanced', 'crystal'].includes(rawParsed.glassDepth)
      ? rawParsed.glassDepth
      : 'balanced';
    const resolvedBudgetPulseLight = Boolean(rawParsed.budgetPulseLight);

    const validCurrency = ['TRY', 'USD', 'EUR', 'RUB'].includes(rawParsed.currency)
      ? rawParsed.currency
      : 'TRY';

    const validBufAsset = ['TRY', 'USD', 'EUR', 'GOLD'].includes(rawParsed.buffer && rawParsed.buffer.assetType)
      ? rawParsed.buffer.assetType
      : 'TRY';
    const migratedBuffer = {
      balanceTry: safePosNumber(rawParsed.buffer && rawParsed.buffer.balanceTry, 0),
      periodNetTry: Number.isFinite(Number(rawParsed.buffer && rawParsed.buffer.periodNetTry))
        ? Number(rawParsed.buffer.periodNetTry)
        : 0,
      assetType: validBufAsset,
      assetAmount: safePosNumber(rawParsed.buffer && rawParsed.buffer.assetAmount, 0),
      history: Array.isArray(rawParsed.buffer && rawParsed.buffer.history)
        ? rawParsed.buffer.history.filter((h) => h && typeof h === 'object')
        : [],
    };

    return {
      ...fallback,
      ...rawParsed,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      version: CURRENT_SCHEMA_VERSION,
      theme: themeMeta ? themeMeta.mode : rawParsed.theme === 'dark' ? 'dark' : 'light',
      themeId: resolvedThemeId,
      fxIntensity: resolvedFx,
      reduceMotion: resolvedFx === 'static',
      glassDepth: resolvedGlassDepth,
      budgetPulseLight: resolvedBudgetPulseLight,
      currency: validCurrency,
      rates: {
        USD: safeRate(rawParsed.rates && rawParsed.rates.USD, fallback.rates.USD),
        EUR: safeRate(rawParsed.rates && rawParsed.rates.EUR, fallback.rates.EUR),
        RUB: safeRate(rawParsed.rates && rawParsed.rates.RUB, fallback.rates.RUB || 0.36),
        GOLD: safeRate(rawParsed.rates && rawParsed.rates.GOLD, fallback.rates.GOLD),
      },
      ratesMeta: {
        autoUpdate:
          rawParsed.ratesMeta && typeof rawParsed.ratesMeta.autoUpdate === 'boolean'
            ? rawParsed.ratesMeta.autoUpdate
            : true,
        lastUpdatedAt:
          rawParsed.ratesMeta && typeof rawParsed.ratesMeta.lastUpdatedAt === 'string'
            ? rawParsed.ratesMeta.lastUpdatedAt
            : null,
        source:
          rawParsed.ratesMeta && (rawParsed.ratesMeta.source === 'manual' || rawParsed.ratesMeta.source === 'live')
            ? rawParsed.ratesMeta.source
            : 'live',
      },
      payday,
      vizMode: ['sankey', 'donut', 'jars'].includes(rawParsed.vizMode) ? rawParsed.vizMode : 'sankey',
      budgetModel: ['50_30_20', 'pay_yourself_first', 'zero_based', 'daily_limit'].includes(
        rawParsed.budgetModel
      )
        ? rawParsed.budgetModel
        : '50_30_20',
      savingsTargetPct: Math.min(60, Math.max(5, parseInt(rawParsed.savingsTargetPct, 10) || 20)),
      incomeMode: rawParsed.incomeMode === 'items' ? 'items' : 'single',
      singleIncomeTry: safePosNumber(rawParsed.singleIncomeTry, 0),
      singleIncomeStatus: rawParsed.singleIncomeStatus === 'expected' ? 'expected' : 'received',
      singleWeekendRule: ['none', 'prev_friday', 'next_monday'].includes(rawParsed.singleWeekendRule)
        ? rawParsed.singleWeekendRule
        : 'none',
      categories: sanitizeCategories(rawParsed.categories, fallback.categories),
      categoryLimits: sanitizeCategoryLimits(rawParsed.categoryLimits),
      tags:
        Array.isArray(rawParsed.tags) && rawParsed.tags.length > 0
          ? rawParsed.tags.filter((t) => t && typeof t === 'object' && t.name)
          : fallback.tags,
      incomeItems: Array.isArray(rawParsed.incomeItems)
        ? sanitizeIncomeItems(rawParsed.incomeItems, payday)
        : sanitizeIncomeItems(fallback.incomeItems, payday),
      expenses: sanitizeExpenses(rawParsed.expenses),
      subscriptions: sanitizeSubscriptions(rawParsed.subscriptions),
      installments: sanitizeInstallments(rawParsed.installments),
      buffer: migratedBuffer,
      goals: sanitizeGoals(rawParsed.goals),
      debts: sanitizeDebts(rawParsed.debts),
      accounts: sanitizeAccounts(rawParsed.accounts),
      cardInstallments: sanitizeCardInstallments(rawParsed.cardInstallments),
      cardPaymentsPeriodTry: safePosNumber(rawParsed.cardPaymentsPeriodTry, 0),
      receivables: sanitizeReceivables(rawParsed.receivables),
      netWorthIncludeJars:
        typeof rawParsed.netWorthIncludeJars === 'boolean' ? rawParsed.netWorthIncludeJars : true,
      lifeEvents: sanitizeLifeEvents(rawParsed.lifeEvents),
      periodHistory: Array.isArray(rawParsed.periodHistory)
        ? rawParsed.periodHistory.filter((p) => p && typeof p === 'object')
        : [],
      lastBackupAt:
        typeof (rawParsed.backupMeta && rawParsed.backupMeta.lastBackupAt) === 'string'
          ? rawParsed.backupMeta.lastBackupAt
          : typeof rawParsed.lastBackupAt === 'string'
          ? rawParsed.lastBackupAt
          : null,
      restoredFromBackupAt:
        typeof rawParsed.restoredFromBackupAt === 'string' ? rawParsed.restoredFromBackupAt : null,
      dirtySinceBackup: Boolean(rawParsed.dirtySinceBackup),
      backupMeta: {
        lastBackupAt:
          typeof (rawParsed.backupMeta && rawParsed.backupMeta.lastBackupAt) === 'string'
            ? rawParsed.backupMeta.lastBackupAt
            : typeof rawParsed.lastBackupAt === 'string'
            ? rawParsed.lastBackupAt
            : null,
        changesSinceBackup: safePosNumber(
          rawParsed.backupMeta && rawParsed.backupMeta.changesSinceBackup,
          rawParsed.dirtySinceBackup ? 1 : 0
        ),
        dismissedAt:
          rawParsed.backupMeta && typeof rawParsed.backupMeta.dismissedAt === 'string'
            ? rawParsed.backupMeta.dismissedAt
            : null,
        dismissedUntil:
          rawParsed.backupMeta && typeof rawParsed.backupMeta.dismissedUntil === 'string'
            ? rawParsed.backupMeta.dismissedUntil
            : null,
      },
      focusView: ['overview', 'today', 'plan', 'assets'].includes(rawParsed.focusView)
        ? rawParsed.focusView
        : 'overview',
      leakThresholdTry: Math.max(1, safePosNumber(rawParsed.leakThresholdTry, 250)),
      workHours: {
        enabled: Boolean(rawParsed.workHours && rawParsed.workHours.enabled),
        monthlyHours: Math.min(
          744,
          Math.max(1, parseInt(rawParsed.workHours && rawParsed.workHours.monthlyHours, 10) || 180)
        ),
      },
      aiConfig: {
        ...fallback.aiConfig,
        ...(rawParsed.aiConfig && typeof rawParsed.aiConfig === 'object' ? rawParsed.aiConfig : {}),
      },
      modules: {
        ...fallback.modules,
        ...(rawParsed.modules && typeof rawParsed.modules === 'object' ? rawParsed.modules : {}),
      },
    };
  }

  // İçe aktarılan JSON yedeğini mevcut veriye dokunmadan önce katı biçimde doğrular
  function validateImportedPayload(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: tt('storeMsg.importInvalidStructure') };
    }
    const candidate =
      parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
        ? parsed.data
        : parsed;

    const hasKnownKey =
      'currency' in candidate ||
      'categories' in candidate ||
      'expenses' in candidate ||
      'incomeItems' in candidate ||
      'singleIncomeTry' in candidate;

    if (!hasKnownKey) {
      return { ok: false, error: tt('storeMsg.importNotDenkva') };
    }

    if (candidate.expenses != null && !Array.isArray(candidate.expenses)) {
      return { ok: false, error: tt('storeMsg.importBadExpenses') };
    }
    if (candidate.subscriptions != null && !Array.isArray(candidate.subscriptions)) {
      return { ok: false, error: tt('storeMsg.importBadSubs') };
    }
    if (candidate.categories != null && !Array.isArray(candidate.categories)) {
      return { ok: false, error: tt('storeMsg.importBadCategories') };
    }
    if (candidate.rates != null && typeof candidate.rates !== 'object') {
      return { ok: false, error: tt('storeMsg.importBadRates') };
    }
    if (candidate.accounts != null && !Array.isArray(candidate.accounts)) {
      return { ok: false, error: tt('storeMsg.importBadAccounts') };
    }
    if (candidate.receivables != null && !Array.isArray(candidate.receivables)) {
      return { ok: false, error: tt('storeMsg.importBadReceivables') };
    }
    if (
      candidate.categoryLimits != null &&
      (typeof candidate.categoryLimits !== 'object' || Array.isArray(candidate.categoryLimits))
    ) {
      return { ok: false, error: tt('storeMsg.importBadCatLimits') };
    }

    return { ok: true, data: candidate };
  }

  App.Migrations = {
    CURRENT_SCHEMA_VERSION,
    migrateState,
    validateImportedPayload,
    sanitizeIncomeItems,
  };
})(window);
