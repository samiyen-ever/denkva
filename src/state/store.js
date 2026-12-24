/* ==========================================================================
   MaaşAkışı - Merkezi Durum Yönetimi ve Otomatik localStorage Kaydı
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getLoc = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');
  const STORAGE_KEY = 'maas_akisi_v1';

  let state = loadState();
  let lastDarkThemeId = state.theme === 'dark' && state.themeId ? state.themeId : 'velvet_night';
  const listeners = new Set();

  function loadState() {
    const fallback = App.Defaults.createInitialState();
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (App.Migrations) {
        return App.Migrations.migrateState(parsed, true);
      }
      return fallback;
    } catch (err) {
      return fallback;
    }
  }

  let storageWarningShown = false;

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storageWarningShown = false;
    } catch (err) {
      if (!storageWarningShown) {
        storageWarningShown = true;
        const msg = tt('storeMsg.storageFull');
        if (App.UI && typeof App.UI.showToast === 'function') {
          App.UI.showToast(msg);
        } else {
          setTimeout(() => {
            if (App.UI && typeof App.UI.showToast === 'function') {
              App.UI.showToast(msg);
            }
          }, 300);
        }
      }
    }
  }

  function notify(skipDirtyMark) {
    if (!skipDirtyMark) {
      const inDemo = Boolean(App.Features && App.Features.DemoMode && App.Features.DemoMode.isDemoMode());
      const curMeta = state.backupMeta || {
        lastBackupAt: state.lastBackupAt || null,
        changesSinceBackup: 0,
        dismissedAt: null,
      };
      const nextDirty = Boolean(state.restoredFromBackupAt || state.lastBackupAt) || Boolean(state.dirtySinceBackup);
      if (!inDemo) {
        state = {
          ...state,
          dirtySinceBackup: nextDirty,
          backupMeta: {
            ...curMeta,
            lastBackupAt: curMeta.lastBackupAt || state.lastBackupAt || null,
            changesSinceBackup: (Number(curMeta.changesSinceBackup) || 0) + 1,
          },
        };
      } else if (state.restoredFromBackupAt || state.lastBackupAt) {
        state = { ...state, dirtySinceBackup: true };
      }
    }
    saveState();
    listeners.forEach((fn) => fn(state));
  }

  function getState() {
    return state;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return function unsubscribe() {
      listeners.delete(fn);
    };
  }

  // Hesaplanan Toplamlar
  function getIncomeStatusTotals() {
    if (App.Cashflow) {
      return App.Cashflow.getIncomeStatusTotals(state);
    }
    const total =
      state.incomeMode === 'single'
        ? Number(state.singleIncomeTry) || 0
        : state.incomeItems.reduce((sum, item) => sum + (Number(item.amountTry) || 0), 0);
    return { receivedTry: total, expectedTry: 0, totalTry: total, minTotalTry: total, maxTotalTry: total, hasVariable: false, entries: [] };
  }

  function getTotalIncomeTry() {
    return getIncomeStatusTotals().totalTry;
  }

  function getReceivedIncomeTry() {
    return getIncomeStatusTotals().receivedTry;
  }

  function getExpectedIncomeTry() {
    return getIncomeStatusTotals().expectedTry;
  }

  function getCurrentSubPeriodKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  function getSubscriptionCycleTotalTry(sub, st) {
    if (!sub) return 0;
    const refState = st || state;
    const cur = sub.nativeCurrency || 'TRY';
    if ((cur === 'USD' || cur === 'EUR' || cur === 'RUB') && Number(sub.nativeAmount) > 0 && App.Utils && App.Utils.toTry) {
      return App.Utils.toTry(Number(sub.nativeAmount), cur, refState.rates);
    }
    return Math.max(0, Number(sub.amountTry) || 0);
  }

  function getSubscriptionMyCycleTry(sub, st) {
    const totalTry = getSubscriptionCycleTotalTry(sub, st);
    if (sub && sub.shared && sub.shared.enabled) {
      if (sub.shared.myShareTry != null && Number(sub.shared.myShareTry) >= 0) {
        return Math.min(totalTry, Number(sub.shared.myShareTry));
      }
      const people = Math.max(2, parseInt(sub.shared.peopleCount, 10) || 2);
      return totalTry / people;
    }
    return totalTry;
  }

  function getSubscriptionMonthlyTry(sub, st) {
    if (!sub) return 0;
    const status = sub.status || (sub.active === false ? 'paused' : 'active');
    if (status === 'paused' || status === 'trial') return 0;
    const myCycle = getSubscriptionMyCycleTry(sub, st);
    if (sub.billingCycle === 'yearly') return myCycle / 12;
    if (sub.billingCycle === 'quarterly') return myCycle / 3;
    return myCycle;
  }

  function getActiveSubscriptionsTry() {
    const curKey = getCurrentSubPeriodKey();
    return (state.subscriptions || [])
      .filter((s) => {
        const status = s.status || (s.active === false ? 'paused' : 'active');
        if (status !== 'active') return false;
        // Bu dönem zaten "Ödendi / Gidere İşle" ile harcamaya aktarıldıysa çift sayma
        if (s.lastPaidPeriodKey && s.lastPaidPeriodKey === curKey) return false;
        return true;
      })
      .reduce((sum, s) => sum + getSubscriptionMonthlyTry(s, state), 0);
  }

  function getActiveInstallmentsTry() {
    if (!state.modules || !state.modules.installments) return 0;
    return (state.installments || [])
      .filter((item) => item.active && (item.type === 'fixed' || (Number(item.remainingMonths) || 0) > 0))
      .reduce((sum, item) => sum + (Number(item.monthlyAmountTry) || 0), 0);
  }

  function getNormalExpensesTry() {
    return state.expenses.reduce(
      (sum, item) => sum + (Number(item.amountTry) || 0),
      0
    );
  }

  function getTotalExpensesTry() {
    return getNormalExpensesTry() + getActiveSubscriptionsTry() + getActiveInstallmentsTry();
  }

  function getAccountById(id) {
    if (!id) return null;
    return (state.accounts || []).find((a) => a.id === id) || null;
  }

  function getCardInstallmentFutureBlockedTry(plan, expensesList) {
    if (!plan) return 0;
    const remCount = Math.max(0, parseInt(plan.remainingInstallments, 10) || 0);
    const total = Math.max(0, Number(plan.totalAmountTry) || 0);
    const curIdx = Math.max(1, parseInt(plan.currentInstallment, 10) || 1);
    const monthly = Math.max(0, Number(plan.monthlyAmountTry) || 0);
    let blocked =
      remCount <= 0
        ? 0
        : total > 0
        ? Math.max(0, Math.round((total - curIdx * monthly) * 100) / 100)
        : Math.round(remCount * monthly * 100) / 100;
    // Bu dönemin taksit gideri henüz "Sıradaki" ise kart borcuna (debtTry) girmemiştir;
    // limit blokesi ve Net Servet şaşmasın diye bloke tutarına dahil edilir.
    if (plan.currentExpenseId && Array.isArray(expensesList)) {
      const curExp = expensesList.find((e) => e && e.id === plan.currentExpenseId);
      if (curExp && curExp.status === 'upcoming') {
        blocked = Math.round((blocked + (Number(curExp.amountTry) || 0)) * 100) / 100;
      }
    }
    return blocked;
  }

  function getAccountLiveValueTry(account, ratesObj) {
    if (!account) return 0;
    if (account.type === 'credit_card') return 0;
    if (account.type === 'investment') {
      const at = account.assetType || 'TRY';
      if (at !== 'TRY') {
        const unit = App.Utils.getAssetUnitTry(at, ratesObj || state.rates);
        return (Number(account.assetAmount) || 0) * unit;
      }
      return Math.max(0, Number(account.balanceTry) || 0);
    }
    return Number(account.balanceTry) || 0;
  }

  // Gider/gelir eklendiğinde, güncellendiğinde, silindiğinde veya durum değiştiğinde bağlı hesap/kartı simetrik günceller
  function adjustAccountListByDelta(accountsList, accountId, kind, amountTry, sign, ratesObj) {
    const amt = Number(amountTry) || 0;
    if (!accountId || !(amt > 0) || !Array.isArray(accountsList) || accountsList.length === 0) {
      return accountsList;
    }
    const dir = sign === -1 ? -1 : 1;
    let changed = false;
    const next = accountsList.map((acc) => {
      if (acc.id !== accountId) return acc;
      changed = true;
      if (acc.type === 'credit_card') {
        const delta = (kind === 'expense' ? amt : -amt) * dir;
        const nextDebt = Math.max(0, (Number(acc.debtTry) || 0) + delta);
        let nextBilled = Math.min(nextDebt, Math.max(0, Number(acc.billedDebtTry) || 0));
        // Kredi kartına ödeme yapıldığında (kind === 'income', dir === 1) önce kesilmiş ekstre borcundan düş
        if (kind === 'income' && dir === 1 && nextBilled > 0) {
          nextBilled = Math.max(0, nextBilled - amt);
        }
        return { ...acc, debtTry: nextDebt, billedDebtTry: nextBilled };
      }
      const delta = (kind === 'income' ? amt : -amt) * dir;
      if (acc.type === 'investment') {
        const at = acc.assetType || 'TRY';
        if (at !== 'TRY') {
          const unit = App.Utils.getAssetUnitTry(at, ratesObj || state.rates);
          const nextUnits = Math.max(0, (Number(acc.assetAmount) || 0) + (unit > 0 ? delta / unit : 0));
          return { ...acc, assetAmount: nextUnits, balanceTry: nextUnits * unit };
        }
        return { ...acc, balanceTry: Math.max(0, (Number(acc.balanceTry) || 0) + delta) };
      }
      // bank | cash
      return { ...acc, balanceTry: (Number(acc.balanceTry) || 0) + delta };
    });
    return changed ? next : accountsList;
  }

  // Ödendi vs Sıradaki (Bekleyen) Gider ve Gerçek Serbest Bakiye Hesabı
  function getPaymentBreakdown() {
    const incomeTotals = getIncomeStatusTotals();
    let paidTry = 0;
    let paidCreditCardTry = 0;
    let upcomingTry = 0;

    const ccIdSet = new Set(
      (state.accounts || []).filter((a) => a.type === 'credit_card').map((a) => a.id)
    );

    state.expenses.forEach((e) => {
      const amt = Number(e.amountTry) || 0;
      if (e.status === 'upcoming') {
        upcomingTry += amt;
      } else {
        paidTry += amt;
        if ((e.accountId && ccIdSet.has(e.accountId)) || e.wasCreditCard) {
          paidCreditCardTry += amt;
        }
      }
    });

    (state.subscriptions || [])
      .filter((s) => s.active)
      .forEach((s) => {
        const amt = getSubscriptionMonthlyTry(s);
        if (s.paymentStatus === 'paid') paidTry += amt;
        else upcomingTry += amt;
      });

    if (state.modules && state.modules.installments) {
      (state.installments || [])
        .filter((i) => i.active && (i.type === 'fixed' || (Number(i.remainingMonths) || 0) > 0))
        .forEach((i) => {
          const amt = Number(i.monthlyAmountTry) || 0;
          if (i.paymentStatus === 'paid') paidTry += amt;
          else upcomingTry += amt;
        });
    }

    const bufferPeriodNetTry = Number(state.buffer && state.buffer.periodNetTry) || 0;
    const cardPaymentsPeriodTry = Math.max(0, Number(state.cardPaymentsPeriodTry) || 0);
    // Bu dönem kredi kartıyla ödenip henüz ekstresi kapatılmamış harcama payı nakit bakiyeyi anında düşürmez
    const unpaidCcExpensesTry = Math.max(0, paidCreditCardTry - cardPaymentsPeriodTry);
    const cashOnHandTry = incomeTotals.receivedTry - (paidTry - unpaidCcExpensesTry) - bufferPeriodNetTry;
    // Sıradaki tüm ödemeler düşüldükten sonra kalan gerçek serbest bakiye (kredi kartı harcamaları esneklikten düşülür)
    const freeCashAfterUpcomingTry = incomeTotals.receivedTry - paidTry - bufferPeriodNetTry - upcomingTry;
    // Beklenen gelirler de gelince tahmini dönem sonu serbest bakiye
    const projectedFreeTry = freeCashAfterUpcomingTry + incomeTotals.expectedTry;

    return {
      paidTry,
      paidCreditCardTry,
      upcomingTry,
      bufferPeriodNetTry,
      cashOnHandTry,
      freeCashAfterUpcomingTry,
      projectedFreeTry,
    };
  }

  function getCategoryById(id) {
    return (
      state.categories.find((c) => c.id === id) ||
      state.categories[0] || {
        id: 'cat_diger',
        name: 'Diğer',
        color: '#64748b',
        icon: 'tag',
      }
    );
  }

  function getBudgetBreakdown() {
    const incomeTotals = getIncomeStatusTotals();
    const receivedIncomeTry = incomeTotals.receivedTry;
    const expectedIncomeTry = incomeTotals.expectedTry;
    const totalIncomeTry = incomeTotals.totalTry;
    const totalExpensesTry = getTotalExpensesTry();
    const payBreak = getPaymentBreakdown();

    // Fiili/kavanoz kalan bakiye YALNIZCA "Alındı" durumundaki gelirlerden hesaplanır
    const remainingTry = Math.max(0, payBreak.freeCashAfterUpcomingTry);
    const overspendTry = Math.max(0, -payBreak.freeCashAfterUpcomingTry);

    // Gelir kaynakları (Sankey için fiili alınan + beklenen ayrımı)
    let incomeSources = [];
    if (state.incomeMode === 'single') {
      if (totalIncomeTry > 0) {
        const isPending = state.singleIncomeStatus === 'expected';
        incomeSources = [
          {
            id: 'single_income',
            title: isPending ? tt('storeMsg.totalIncomePending') : tt('storeMsg.totalIncome'),
            amountTry: totalIncomeTry,
            isPrimary: true,
            isPending,
          },
        ];
      }
    } else {
      incomeSources = state.incomeItems
        .map((i) => {
          const isPending = i.status === 'expected';
          const displayTitle =
            i.id === 'inc_ana' && i.title === 'Maaş' ? tt('income.defaultSalaryTitle') : i.title;
          return {
            id: i.id,
            title: isPending ? tt('storeMsg.pendingTitle', { title: displayTitle }) : displayTitle,
            amountTry: App.Cashflow ? App.Cashflow.getMonthlyNormalizedTry(i) : Number(i.amountTry) || 0,
            isPrimary: Boolean(i.isPrimary),
            isPending,
          };
        })
        .filter((i) => i.amountTry > 0)
        .sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0) || b.amountTry - a.amountTry);
    }

    // Kategori bazlı harcamalar (kesinleşmiş vs sıradaki ayrımıyla)
    const catTotals = {};
    const catPendingTotals = {};
    const catCounts = {};
    state.expenses.forEach((exp) => {
      const amt = Number(exp.amountTry) || 0;
      if (amt <= 0) return;
      const cid = getCategoryById(exp.categoryId).id;
      catTotals[cid] = (catTotals[cid] || 0) + amt;
      if (exp.status === 'upcoming') {
        catPendingTotals[cid] = (catPendingTotals[cid] || 0) + amt;
      }
      catCounts[cid] = (catCounts[cid] || 0) + 1;
    });

    const activeSubs = (state.subscriptions || []).filter((s) => s.active && (Number(s.amountTry) || 0) > 0);
    const activeSubsTry = activeSubs.reduce((sum, s) => sum + getSubscriptionMonthlyTry(s), 0);
    const activeInstTry = getActiveInstallmentsTry();
    const activeInstCount = (state.installments || []).filter(
      (i) => i.active && (i.type === 'fixed' || (Number(i.remainingMonths) || 0) > 0)
    ).length;

    const savingIds = App.Defaults.SAVING_CATEGORY_IDS || [];

    const baseIncomeForPct = receivedIncomeTry > 0 ? receivedIncomeTry : 0;
    const baseForShare = Math.max(receivedIncomeTry, totalExpensesTry, 1);
    const categoryFlows = state.categories
      .map((cat) => {
        const amountTry = catTotals[cat.id] || 0;
        const pctInc = baseIncomeForPct > 0 ? (amountTry / baseIncomeForPct) * 100 : 0;
        const isSaving = savingIds.includes(cat.id);
        let alertLevel = 'normal';
        if (!isSaving && baseIncomeForPct > 0) {
          if (pctInc >= 45 || (overspendTry > 0 && pctInc >= 30)) alertLevel = 'danger';
          else if (pctInc >= 30) alertLevel = 'warning';
        }
        const pendingAmt = catPendingTotals[cat.id] || 0;
        return {
          id: cat.id,
          name: App.I18n ? App.I18n.translateCategoryName(cat) : cat.name,
          color: cat.color,
          icon: cat.icon,
          amountTry,
          pendingTry: pendingAmt,
          isPending: amountTry > 0 && pendingAmt >= amountTry * 0.5,
          count: catCounts[cat.id] || 0,
          percentOfIncome: pctInc,
          percentOfExpenses: totalExpensesTry > 0 ? (amountTry / totalExpensesTry) * 100 : 0,
          percentOfBase: (amountTry / baseForShare) * 100,
          alertLevel,
        };
      })
      .filter((c) => c.amountTry > 0);

    if (activeSubsTry > 0) {
      const subPctInc = baseIncomeForPct > 0 ? (activeSubsTry / baseIncomeForPct) * 100 : 0;
      const subPendingTry = activeSubs
        .filter((s) => s.paymentStatus !== 'paid')
        .reduce((sum, s) => sum + getSubscriptionMonthlyTry(s), 0);
      categoryFlows.push({
        id: 'cat_abonelikler_auto',
        name: tt('viz.subsNode'),
        color: '#6366f1',
        icon: 'repeat',
        amountTry: activeSubsTry,
        pendingTry: subPendingTry,
        isPending: subPendingTry >= activeSubsTry * 0.5,
        count: activeSubs.length,
        percentOfIncome: subPctInc,
        percentOfExpenses: totalExpensesTry > 0 ? (activeSubsTry / totalExpensesTry) * 100 : 0,
        percentOfBase: (activeSubsTry / baseForShare) * 100,
        alertLevel: subPctInc >= 25 ? 'danger' : subPctInc >= 15 ? 'warning' : 'normal',
      });
    }

    if (activeInstTry > 0) {
      const instPctInc = baseIncomeForPct > 0 ? (activeInstTry / baseIncomeForPct) * 100 : 0;
      const instPendingTry = (state.installments || [])
        .filter((i) => i.active && i.paymentStatus !== 'paid' && (i.type === 'fixed' || (Number(i.remainingMonths) || 0) > 0))
        .reduce((sum, i) => sum + (Number(i.monthlyAmountTry) || 0), 0);
      categoryFlows.push({
        id: 'cat_taksitler_auto',
        name: tt('viz.installmentsNode'),
        color: '#0891b2',
        icon: 'credit-card',
        amountTry: activeInstTry,
        pendingTry: instPendingTry,
        isPending: instPendingTry >= activeInstTry * 0.5,
        count: activeInstCount,
        percentOfIncome: instPctInc,
        percentOfExpenses: totalExpensesTry > 0 ? (activeInstTry / totalExpensesTry) * 100 : 0,
        percentOfBase: (activeInstTry / baseForShare) * 100,
        alertLevel: instPctInc >= 45 ? 'danger' : instPctInc >= 30 ? 'warning' : 'normal',
      });
    }

    categoryFlows.sort((a, b) => b.amountTry - a.amountTry);

    return {
      receivedIncomeTry,
      expectedIncomeTry,
      totalIncomeTry,
      totalExpensesTry,
      activeSubsTry,
      activeInstTry,
      remainingTry,
      overspendTry,
      incomeSources,
      categoryFlows,
    };
  }

  // v2-A: Dönem Temposu ve Bütçe Sağlık Durumu Motoru (Alınan Fiili Gelir Bazlı)
  function getBudgetHealth() {
    const incomeTotals = getIncomeStatusTotals();
    const receivedIncomeTry = incomeTotals.receivedTry;
    const expectedIncomeTry = incomeTotals.expectedTry;
    const totalExpensesTry = getTotalExpensesTry();
    const payBreak = getPaymentBreakdown();
    const overspendTry = Math.max(0, -payBreak.freeCashAfterUpcomingTry);
    const cycle = App.Utils.getPaydayCountdown(state.payday);

    const trSuf = App.I18n && App.I18n.trNumberSuffix ? App.I18n.trNumberSuffix : () => "'i";

    if (receivedIncomeTry <= 0) {
      return {
        level: expectedIncomeTry > 0 ? 'warning' : 'empty',
        badge: tt('health.waitingIncome'),
        headline:
          expectedIncomeTry > 0
            ? tt('storeMsg.healthWaitingExpected', { amount: App.Utils.formatMoney(expectedIncomeTry, state) })
            : tt('health.waitingHeadline'),
        detail: tt('health.waitingDetail'),
        spendPct: totalExpensesTry > 0 ? 100 : 0,
        rawSpendPct: totalExpensesTry > 0 ? 100 : 0,
        remainingPct: 0,
        cycleProgressPct: cycle.cycleProgressPct,
        paceDelta: 0,
        cycle,
      };
    }

    const rawSpendPct = Math.round((totalExpensesTry / receivedIncomeTry) * 100);
    const spendPct = Math.min(100, rawSpendPct);
    const remainingPct = Math.max(0, 100 - rawSpendPct);
    const paceDelta = rawSpendPct - cycle.cycleProgressPct;
    const cPct = cycle.cycleProgressPct;

    let level = 'good';
    let badge = tt('health.goodBadge');
    let headline = tt('health.balancedHeadline');
    let detail = tt('health.balancedDetail', {
      cycle: cPct,
      cycleSuf: trSuf(cPct, 'acc'),
      spend: rawSpendPct,
      spendSuf: trSuf(rawSpendPct, 'acc'),
    });

    if (overspendTry > 0) {
      level = 'danger';
      badge = tt('health.dangerBadge');
      headline = tt('health.overspendHeadline', { amount: App.Utils.formatMoney(overspendTry, state) });
      detail =
        expectedIncomeTry > 0
          ? tt('storeMsg.healthOverspendExpected', { amount: App.Utils.formatMoney(expectedIncomeTry, state) })
          : tt('storeMsg.healthOverspendDetail', {
              cycle: cPct,
              cycleLoc: trSuf(cPct, 'loc'),
              spend: rawSpendPct,
              spendDat: trSuf(rawSpendPct, 'dat'),
            });
    } else if (rawSpendPct >= 90) {
      level = 'danger';
      badge = tt('storeMsg.healthCriticalBadge');
      headline = tt('storeMsg.healthCriticalHeadline', {
        spend: rawSpendPct,
        spendAcc: trSuf(rawSpendPct, 'acc'),
      });
      detail = tt('storeMsg.healthCriticalDetail', {
        days: cycle.daysLeft,
        rem: remainingPct,
      });
    } else if (rawSpendPct >= 75 || paceDelta >= 15) {
      level = 'warning';
      badge = paceDelta >= 15 ? tt('health.fastBadge') : tt('health.warnBadge');
      headline =
        paceDelta >= 15
          ? tt('storeMsg.healthFastHeadline', {
              cycle: cPct,
              cycleAcc: trSuf(cPct, 'acc'),
              spend: rawSpendPct,
              spendAcc: trSuf(rawSpendPct, 'acc'),
            })
          : tt('storeMsg.healthNearLimitHeadline', {
              spend: rawSpendPct,
              spendDat: trSuf(rawSpendPct, 'dat'),
            });
      detail =
        paceDelta >= 15
          ? tt('health.fastDeltaNote', { delta: paceDelta })
          : tt('storeMsg.healthWarnDetail', { days: cycle.daysLeft });
    }

    return {
      level,
      badge,
      headline,
      detail,
      spendPct,
      rawSpendPct,
      remainingPct,
      cycleProgressPct: cycle.cycleProgressPct,
      paceDelta,
      cycle,
    };
  }

  // Eylemler (Actions)
  function setThemeId(themeId) {
    const resolvedId = App.Defaults.resolveThemeId ? App.Defaults.resolveThemeId(themeId) : themeId;
    const meta = (App.Defaults.THEMES || []).find((t) => t.id === resolvedId);
    if (!meta) return;
    if (meta.mode === 'dark') {
      lastDarkThemeId = meta.id;
    }
    state = { ...state, themeId: meta.id, theme: meta.mode };
    notify(true);
  }

  function toggleTheme() {
    const nextId = state.theme === 'dark' ? 'light' : lastDarkThemeId || 'velvet_night';
    setThemeId(nextId);
  }

  function setFxIntensity(level) {
    if (!['vivid', 'calm', 'static'].includes(level)) return;
    state = { ...state, fxIntensity: level, reduceMotion: level === 'static' };
    notify(true);
  }

  function toggleReduceMotion() {
    const next = state.fxIntensity === 'static' ? 'calm' : 'static';
    setFxIntensity(next);
  }

  function setGlassDepth(depth) {
    if (!['matte', 'balanced', 'crystal'].includes(depth)) return;
    state = { ...state, glassDepth: depth };
    notify(true);
  }

  function setBudgetPulseLight(enabled) {
    state = { ...state, budgetPulseLight: Boolean(enabled) };
    notify(true);
  }

  function setVizMode(mode) {
    if (mode !== 'sankey' && mode !== 'donut' && mode !== 'jars') return;
    state = { ...state, vizMode: mode };
    notify(true);
  }

  function setBudgetModel(model) {
    const valid = ['50_30_20', 'pay_yourself_first', 'zero_based', 'daily_limit'];
    if (!valid.includes(model)) return;
    state = { ...state, budgetModel: model };
    notify();
  }

  function setSavingsTargetPct(pct) {
    const safe = Math.min(60, Math.max(5, parseInt(pct, 10) || 20));
    state = { ...state, savingsTargetPct: safe };
    notify();
  }

  // Abonelik Eylemleri
  function addSubscription(payload) {
    const name = (payload.name || '').trim() || tt('storeMsg.defaultSubName');
    const short =
      (payload.short || '').trim() ||
      name
        .split(/\s+/)
        .map((w) => w[0] || '')
        .join('')
        .slice(0, 2)
        .toUpperCase();

    const allowedCycles = ['monthly', 'quarterly', 'yearly'];
    const billingCycle = allowedCycles.includes(payload.billingCycle) ? payload.billingCycle : 'monthly';
    const allowedStatuses = ['active', 'trial', 'paused'];
    const status = allowedStatuses.includes(payload.status)
      ? payload.status
      : payload.active === false
      ? 'paused'
      : 'active';
    const allowedCurr = ['TRY', 'USD', 'EUR', 'RUB'];
    const nativeCurrency = allowedCurr.includes(payload.nativeCurrency) ? payload.nativeCurrency : 'TRY';
    const nativeAmount =
      payload.nativeAmount != null && Number(payload.nativeAmount) >= 0
        ? Math.max(0, Number(payload.nativeAmount) || 0)
        : Math.max(0, Number(payload.amountTry) || 0);
    const amountTry =
      (nativeCurrency === 'USD' || nativeCurrency === 'EUR' || nativeCurrency === 'RUB') && nativeAmount > 0
        ? App.Utils.toTry(nativeAmount, nativeCurrency, state.rates)
        : Math.max(0, Number(payload.amountTry) || nativeAmount);

    const rawShared = payload.shared && typeof payload.shared === 'object' ? payload.shared : null;
    const shared =
      rawShared && rawShared.enabled
        ? {
            enabled: true,
            peopleCount: Math.max(2, Math.min(20, parseInt(rawShared.peopleCount, 10) || 2)),
            myShareTry:
              rawShared.myShareTry != null && Number(rawShared.myShareTry) >= 0
                ? Number(rawShared.myShareTry)
                : null,
          }
        : { enabled: false, peopleCount: 2, myShareTry: null };

    const newSub = {
      id: App.Utils.createId('sub'),
      templateId: payload.templateId || null,
      name,
      planName: typeof payload.planName === 'string' ? payload.planName.trim() : '',
      serviceCategory:
        typeof payload.serviceCategory === 'string' && payload.serviceCategory.trim()
          ? payload.serviceCategory.trim()
          : 'Diğer',
      amountTry,
      nativeCurrency,
      nativeAmount,
      previousAmountTry: null,
      lastAmountChangeAt: null,
      priceHistory: [],
      billingCycle,
      renewalMonth: Math.min(12, Math.max(1, parseInt(payload.renewalMonth, 10) || new Date().getMonth() + 1)),
      renewalDay: Math.min(31, Math.max(1, parseInt(payload.renewalDay, 10) || 1)),
      status,
      active: status !== 'paused',
      trialEndDate:
        typeof payload.trialEndDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.trialEndDate)
          ? payload.trialEndDate
          : null,
      accountId: typeof payload.accountId === 'string' && payload.accountId ? payload.accountId : null,
      paymentLabel: typeof payload.paymentLabel === 'string' ? payload.paymentLabel.trim() : '',
      shared,
      lastPaidPeriodKey: null,
      color: payload.color || '#6366f1',
      short,
      paymentStatus: payload.paymentStatus === 'paid' ? 'paid' : 'upcoming',
      priority: payload.priority === 'critical' ? 'critical' : 'flexible',
    };
    state = { ...state, subscriptions: [...(state.subscriptions || []), newSub] };
    notify();
    return newSub;
  }

  function updateSubscription(id, updates) {
    const allowedCycles = ['monthly', 'quarterly', 'yearly'];
    const allowedStatuses = ['active', 'trial', 'paused'];
    const allowedCurr = ['TRY', 'USD', 'EUR', 'RUB'];

    state = {
      ...state,
      subscriptions: (state.subscriptions || []).map((sub) => {
        if (sub.id !== id) return sub;
        const oldAmt = getSubscriptionCycleTotalTry(sub, state);
        const nativeCurrency = allowedCurr.includes(updates.nativeCurrency)
          ? updates.nativeCurrency
          : sub.nativeCurrency || 'TRY';
        const nativeAmount =
          updates.nativeAmount != null
            ? Math.max(0, Number(updates.nativeAmount) || 0)
            : updates.amountTry != null && nativeCurrency === 'TRY'
            ? Math.max(0, Number(updates.amountTry) || 0)
            : sub.nativeAmount != null
            ? Number(sub.nativeAmount)
            : oldAmt;
        const newAmt =
          (nativeCurrency === 'USD' || nativeCurrency === 'EUR' || nativeCurrency === 'RUB') && nativeAmount > 0
            ? App.Utils.toTry(nativeAmount, nativeCurrency, state.rates)
            : updates.amountTry != null
            ? Math.max(0, Number(updates.amountTry) || 0)
            : nativeAmount;

        let previousAmountTry =
          sub.previousAmountTry != null && Number(sub.previousAmountTry) > 0
            ? Number(sub.previousAmountTry)
            : null;
        let lastAmountChangeAt = sub.lastAmountChangeAt || null;
        const priceHistory = Array.isArray(sub.priceHistory) ? sub.priceHistory.slice(-11) : [];

        if (oldAmt > 0 && Math.abs(newAmt - oldAmt) > 0.01) {
          priceHistory.push({
            amountTry: oldAmt,
            nativeAmount: sub.nativeAmount != null ? Number(sub.nativeAmount) : oldAmt,
            nativeCurrency: sub.nativeCurrency || 'TRY',
            changedAt: new Date().toISOString(),
          });
        }

        if (oldAmt > 0 && newAmt > oldAmt) {
          previousAmountTry = oldAmt;
          lastAmountChangeAt = new Date().toISOString();
        } else if (newAmt < oldAmt && previousAmountTry != null && newAmt <= previousAmountTry) {
          previousAmountTry = null;
          lastAmountChangeAt = null;
        }

        const nextStatus = allowedStatuses.includes(updates.status)
          ? updates.status
          : sub.status || (sub.active === false ? 'paused' : 'active');
        const nextShared =
          updates.shared && typeof updates.shared === 'object'
            ? updates.shared.enabled
              ? {
                  enabled: true,
                  peopleCount: Math.max(2, Math.min(20, parseInt(updates.shared.peopleCount, 10) || 2)),
                  myShareTry:
                    updates.shared.myShareTry != null && Number(updates.shared.myShareTry) >= 0
                      ? Number(updates.shared.myShareTry)
                      : null,
                }
              : { enabled: false, peopleCount: 2, myShareTry: null }
            : sub.shared || { enabled: false, peopleCount: 2, myShareTry: null };

        return {
          ...sub,
          name: updates.name != null ? (String(updates.name).trim() || sub.name) : sub.name,
          planName: updates.planName != null ? String(updates.planName).trim() : sub.planName || '',
          serviceCategory:
            updates.serviceCategory != null && String(updates.serviceCategory).trim()
              ? String(updates.serviceCategory).trim()
              : sub.serviceCategory || 'Diğer',
          amountTry: newAmt,
          nativeCurrency,
          nativeAmount,
          previousAmountTry,
          lastAmountChangeAt,
          priceHistory,
          billingCycle: allowedCycles.includes(updates.billingCycle)
            ? updates.billingCycle
            : sub.billingCycle || 'monthly',
          renewalMonth:
            updates.renewalMonth != null
              ? Math.min(12, Math.max(1, parseInt(updates.renewalMonth, 10) || 1))
              : sub.renewalMonth || 1,
          renewalDay:
            updates.renewalDay != null
              ? Math.min(31, Math.max(1, parseInt(updates.renewalDay, 10) || sub.renewalDay))
              : sub.renewalDay,
          status: nextStatus,
          active: nextStatus !== 'paused',
          trialEndDate:
            updates.trialEndDate !== undefined
              ? typeof updates.trialEndDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(updates.trialEndDate)
                ? updates.trialEndDate
                : null
              : sub.trialEndDate || null,
          accountId: updates.accountId !== undefined ? updates.accountId || null : sub.accountId || null,
          paymentLabel:
            updates.paymentLabel !== undefined
              ? String(updates.paymentLabel || '').trim()
              : sub.paymentLabel || '',
          shared: nextShared,
          color: updates.color || sub.color,
        };
      }),
    };
    notify();
  }

  function markSubscriptionPaidToExpense(id) {
    const sub = (state.subscriptions || []).find((s) => s.id === id);
    if (!sub) return { ok: false, error: tt('storeMsg.subNotFound') };
    const curKey = getCurrentSubPeriodKey();
    if (sub.lastPaidPeriodKey === curKey) {
      return { ok: false, duplicate: true, error: tt('storeMsg.subAlreadyBooked') };
    }

    const myCycleTry = getSubscriptionMyCycleTry(sub, state);
    const cats = state.categories || [];
    const subCat =
      cats.find((c) => c.id === 'cat_abonelik') ||
      cats.find((c) => /abonelik|fatura/i.test(c.name || '')) ||
      cats[0];

    const title = sub.planName ? `${sub.name} (${sub.planName})` : sub.name;
    const createdExpense = addExpense({
      title,
      amountTry: myCycleTry,
      categoryId: subCat ? subCat.id : 'cat_diger',
      tagId: 'tag_planli',
      date: App.Utils.getTodayIso(),
      note: tt('storeMsg.subBookedNote'),
      status: 'paid',
      priority: sub.priority || 'flexible',
      accountId: sub.accountId || null,
      isRecurring: false,
    });

    // Sonraki yenileme ayını döngüye göre ilerlet (yıllık/3 aylıkta ay güncellenir)
    const curMonth = sub.renewalMonth || new Date().getMonth() + 1;
    const nextMonth =
      sub.billingCycle === 'quarterly'
        ? ((curMonth - 1 + 3) % 12) + 1
        : curMonth;

    state = {
      ...state,
      subscriptions: (state.subscriptions || []).map((s) =>
        s.id === id
          ? {
              ...s,
              paymentStatus: 'paid',
              lastPaidPeriodKey: curKey,
              renewalMonth: nextMonth,
            }
          : s
      ),
    };
    notify();
    return { ok: true, amountTry: myCycleTry, expense: createdExpense };
  }

  function toggleSubscriptionActive(id) {
    state = {
      ...state,
      subscriptions: (state.subscriptions || []).map((sub) => {
        if (sub.id !== id) return sub;
        const curStatus = sub.status || (sub.active === false ? 'paused' : 'active');
        const nextStatus = curStatus === 'paused' ? 'active' : 'paused';
        return { ...sub, status: nextStatus, active: nextStatus !== 'paused' };
      }),
    };
    notify();
  }

  function deleteSubscription(id) {
    const list = state.subscriptions || [];
    const idx = list.findIndex((sub) => sub.id === id);
    if (idx === -1) return null;
    const removed = { ...list[idx] };
    state = {
      ...state,
      subscriptions: list.filter((sub) => sub.id !== id),
    };
    notify();
    return { item: removed, index: idx };
  }

  function restoreSubscription(item, index) {
    if (!item || !item.id) return;
    const list = (state.subscriptions || []).filter((s) => s.id !== item.id);
    const pos = Math.min(list.length, Math.max(0, Number(index) || 0));
    list.splice(pos, 0, item);
    state = { ...state, subscriptions: list };
    notify();
  }

  // Opsiyonel Modül Aç/Kapa
  function toggleModule(moduleKey) {
    const allowed = [
      'simulator',
      'installments',
      'quickPaste',
      'projection',
      'abCompare',
      'leakRadar',
      'bufferJar',
      'priorityOrder',
      'aiAssistant',
    ];
    if (!allowed.includes(moduleKey)) return;
    state = {
      ...state,
      modules: {
        ...(state.modules || {}),
        [moduleKey]: !(state.modules && state.modules[moduleKey]),
      },
    };
    notify();
  }

  function setLeakThresholdTry(amountTry) {
    const val = Math.max(1, Number(amountTry) || 250);
    state = { ...state, leakThresholdTry: val };
    notify();
  }

  function setWorkHoursConfig(updates) {
    const cur = state.workHours || { enabled: false, monthlyHours: 180 };
    const nextEnabled = updates.enabled !== undefined ? Boolean(updates.enabled) : cur.enabled;
    const rawH = updates.monthlyHours !== undefined ? parseInt(updates.monthlyHours, 10) : cur.monthlyHours;
    const nextHours = Number.isFinite(rawH) ? Math.min(744, Math.max(1, rawH)) : cur.monthlyHours || 180;
    state = {
      ...state,
      workHours: { enabled: nextEnabled, monthlyHours: nextHours },
    };
    notify();
  }

  // Sabit Gider & Taksit Eylemleri
  function addInstallment(payload) {
    const type = payload.type === 'fixed' ? 'fixed' : 'installment';
    const totalMonths = type === 'fixed' ? 0 : Math.max(1, parseInt(payload.totalMonths, 10) || 1);
    const remainingMonths =
      type === 'fixed'
        ? 0
        : Math.min(totalMonths, Math.max(0, parseInt(payload.remainingMonths, 10) || totalMonths));

    const item = {
      id: App.Utils.createId('inst'),
      title: (payload.title || '').trim() || tt('storeMsg.defaultFixedExpense'),
      monthlyAmountTry: Math.max(0, Number(payload.monthlyAmountTry) || 0),
      type,
      totalMonths,
      remainingMonths,
      dueDay: Math.min(31, Math.max(1, parseInt(payload.dueDay, 10) || 1)),
      active: true,
    };
    state = { ...state, installments: [item, ...(state.installments || [])] };
    notify();
  }

  function toggleInstallmentActive(id) {
    state = {
      ...state,
      installments: (state.installments || []).map((item) =>
        item.id === id ? { ...item, active: !item.active } : item
      ),
    };
    notify();
  }

  function payOneInstallment(id) {
    state = {
      ...state,
      installments: (state.installments || []).map((item) => {
        if (item.id !== id || item.type !== 'installment') return item;
        const nextRem = Math.max(0, (Number(item.remainingMonths) || 0) - 1);
        return {
          ...item,
          remainingMonths: nextRem,
          active: nextRem > 0 ? item.active : false,
        };
      }),
    };
    notify();
  }

  function deleteInstallment(id) {
    state = {
      ...state,
      installments: (state.installments || []).filter((i) => i.id !== id),
    };
    notify();
  }

  // Yedekleme Geri Yükleme ve Sıfırlama (abonelik, dönem karnesi ve lastBackupAt korunur)
  function importFullState(parsed, exportedAtFallback) {
    if (!parsed || typeof parsed !== 'object') return false;
    const migrated = App.Migrations
      ? App.Migrations.migrateState(parsed, false)
      : App.Defaults.createInitialState();
    const preservedLastBackup =
      migrated.lastBackupAt ||
      (typeof exportedAtFallback === 'string' ? exportedAtFallback : null);
    state = {
      ...migrated,
      lastBackupAt: preservedLastBackup,
      restoredFromBackupAt: new Date().toISOString(),
      dirtySinceBackup: false,
      backupMeta: {
        lastBackupAt: preservedLastBackup,
        changesSinceBackup: 0,
        dismissedAt: null,
      },
    };
    notify(true);
    return true;
  }

  function resetAllData() {
    state = App.Defaults.createInitialState();
    notify(true);
  }

  function cycleCurrency() {
    const order = App.Defaults.CURRENCY_ORDER;
    const idx = order.indexOf(state.currency);
    const next = order[(idx + 1) % order.length];
    state = { ...state, currency: next };
    notify(true);
  }

  function setRates(usdRate, eurRate, goldRate, metaOpts) {
    const usd = Number(usdRate);
    const eur = Number(eurRate);
    const gold = Number(goldRate) > 0 ? Number(goldRate) : Number(state.rates && state.rates.GOLD) || App.Defaults.DEFAULT_RATES.GOLD;
    const opts = metaOpts && typeof metaOpts === 'object' ? metaOpts : {};
    const rub =
      Number(opts.rub) > 0
        ? Number(opts.rub)
        : Number(state.rates && state.rates.RUB) || App.Defaults.DEFAULT_RATES.RUB || 0.36;
    if (usd > 0 && eur > 0) {
      const curMeta = state.ratesMeta || { autoUpdate: true, lastUpdatedAt: null, source: 'live' };
      const nextSource = opts.source === 'live' ? 'live' : 'manual';
      const nextUpdatedAt =
        typeof opts.lastUpdatedAt === 'string' ? opts.lastUpdatedAt : new Date().toISOString();
      state = {
        ...state,
        rates: { USD: usd, EUR: eur, RUB: rub, GOLD: gold },
        ratesMeta: {
          ...curMeta,
          source: nextSource,
          lastUpdatedAt: nextUpdatedAt,
        },
      };
      notify(Boolean(opts.skipDirty));
    }
  }

  function setRatesAutoUpdate(enabled) {
    const curMeta = state.ratesMeta || { autoUpdate: true, lastUpdatedAt: null, source: 'live' };
    state = {
      ...state,
      ratesMeta: {
        ...curMeta,
        autoUpdate: Boolean(enabled),
      },
    };
    notify(true);
  }

  function setPayday(day) {
    const safeDay = Math.min(31, Math.max(1, parseInt(day, 10) || 15));
    state = { ...state, payday: safeDay };
    notify();
  }

  function setIncomeMode(mode) {
    if (mode !== 'single' && mode !== 'items') return;
    state = { ...state, incomeMode: mode };
    notify();
  }

  function setSingleIncomeTry(amountTry) {
    state = { ...state, singleIncomeTry: Math.max(0, Number(amountTry) || 0) };
    notify();
  }

  function setSingleIncomeOptions(updates) {
    state = {
      ...state,
      singleIncomeStatus:
        updates.status === 'expected' || updates.status === 'received'
          ? updates.status
          : state.singleIncomeStatus,
      singleWeekendRule: ['none', 'prev_friday', 'next_monday'].includes(updates.weekendRule)
        ? updates.weekendRule
        : state.singleWeekendRule,
    };
    notify();
  }

  function addIncomeItem(payloadOrTitle, amountTryLegacy, isPrimaryLegacy) {
    const payload =
      typeof payloadOrTitle === 'object' && payloadOrTitle !== null
        ? payloadOrTitle
        : { title: payloadOrTitle, amountTry: amountTryLegacy, isPrimary: isPrimaryLegacy };

    const id = App.Utils.createId('inc');
    let nextItems = state.incomeItems.slice();
    const shouldBePrimary = Boolean(payload.isPrimary) || nextItems.length === 0;
    if (shouldBePrimary) {
      nextItems = nextItems.map((i) => ({ ...i, isPrimary: false }));
    }
    const dayOfMonth = Math.min(31, Math.max(1, parseInt(payload.dayOfMonth, 10) || state.payday || 15));
    const newItem = {
      id,
      title: (payload.title || '').trim() || tt('storeMsg.defaultIncomeItem'),
      amountType: payload.amountType === 'variable' ? 'variable' : 'fixed',
      amountTry: Math.max(0, Number(payload.amountTry) || 0),
      minAmountTry: Math.max(0, Number(payload.minAmountTry) || 0),
      maxAmountTry: Math.max(0, Number(payload.maxAmountTry) || 0),
      frequency: ['monthly', 'biweekly', 'weekly', 'yearly', 'once'].includes(payload.frequency)
        ? payload.frequency
        : 'monthly',
      dayOfMonth,
      anchorDate: payload.anchorDate || App.Utils.getTodayIso(),
      weekendRule: ['none', 'prev_friday', 'next_monday'].includes(payload.weekendRule)
        ? payload.weekendRule
        : 'none',
      status: payload.status === 'expected' ? 'expected' : 'received',
      isPrimary: shouldBePrimary,
      accountId: typeof payload.accountId === 'string' ? payload.accountId : '',
      isRecurring: Boolean(payload.isRecurring),
    };
    nextItems.push(newItem);
    const nextPayday = shouldBePrimary ? dayOfMonth : state.payday;
    let nextAccounts = state.accounts || [];
    if (newItem.status === 'received' && newItem.accountId) {
      const effAmt = App.Cashflow ? App.Cashflow.getEffectiveItemAmountTry(newItem) : newItem.amountTry;
      nextAccounts = adjustAccountListByDelta(nextAccounts, newItem.accountId, 'income', effAmt, 1, state.rates);
    }
    state = { ...state, incomeItems: nextItems, payday: nextPayday, accounts: nextAccounts };
    notify();
  }

  function updateIncomeItem(id, payloadOrTitle, amountTryLegacy) {
    const updates =
      typeof payloadOrTitle === 'object' && payloadOrTitle !== null
        ? payloadOrTitle
        : { title: payloadOrTitle, amountTry: amountTryLegacy };

    let updatedPrimaryDay = state.payday;
    let nextAccounts = state.accounts || [];
    const nextItems = state.incomeItems.map((item) => {
      if (item.id !== id) return item;
      const dayOfMonth =
        updates.dayOfMonth != null
          ? Math.min(31, Math.max(1, parseInt(updates.dayOfMonth, 10) || item.dayOfMonth))
          : item.dayOfMonth;
      if (item.isPrimary) updatedPrimaryDay = dayOfMonth;
      const updated = {
        ...item,
        title: (updates.title != null ? updates.title : item.title).trim() || item.title,
        amountType:
          updates.amountType === 'variable' || updates.amountType === 'fixed'
            ? updates.amountType
            : item.amountType,
        amountTry:
          updates.amountTry != null ? Math.max(0, Number(updates.amountTry) || 0) : item.amountTry,
        minAmountTry:
          updates.minAmountTry != null
            ? Math.max(0, Number(updates.minAmountTry) || 0)
            : item.minAmountTry,
        maxAmountTry:
          updates.maxAmountTry != null
            ? Math.max(0, Number(updates.maxAmountTry) || 0)
            : item.maxAmountTry,
        frequency: ['monthly', 'biweekly', 'weekly', 'yearly', 'once'].includes(updates.frequency)
          ? updates.frequency
          : item.frequency,
        dayOfMonth,
        anchorDate: updates.anchorDate || item.anchorDate,
        weekendRule: ['none', 'prev_friday', 'next_monday'].includes(updates.weekendRule)
          ? updates.weekendRule
          : item.weekendRule,
        status:
          updates.status === 'expected' || updates.status === 'received'
            ? updates.status
            : item.status,
        accountId:
          updates.accountId != null ? String(updates.accountId) : item.accountId || '',
      };
      if (item.status === 'received' && item.accountId) {
        const oldEff = App.Cashflow ? App.Cashflow.getEffectiveItemAmountTry(item) : item.amountTry;
        nextAccounts = adjustAccountListByDelta(nextAccounts, item.accountId, 'income', oldEff, -1, state.rates);
      }
      if (updated.status === 'received' && updated.accountId) {
        const newEff = App.Cashflow ? App.Cashflow.getEffectiveItemAmountTry(updated) : updated.amountTry;
        nextAccounts = adjustAccountListByDelta(nextAccounts, updated.accountId, 'income', newEff, 1, state.rates);
      }
      return updated;
    });

    state = { ...state, incomeItems: nextItems, payday: updatedPrimaryDay, accounts: nextAccounts };
    notify();
  }

  function toggleIncomeStatus(id) {
    let becameReceived = false;
    if (id === 'single_income') {
      becameReceived = state.singleIncomeStatus === 'expected';
      state = {
        ...state,
        singleIncomeStatus: becameReceived ? 'received' : 'expected',
      };
      notify();
      if (becameReceived && App.ThemeFx) App.ThemeFx.triggerSparkle();
      return;
    }
    let nextAccounts = state.accounts || [];
    state = {
      ...state,
      incomeItems: state.incomeItems.map((item) => {
        if (item.id !== id) return item;
        const next = item.status === 'expected' ? 'received' : 'expected';
        if (next === 'received') becameReceived = true;
        if (item.accountId) {
          const effAmt = App.Cashflow ? App.Cashflow.getEffectiveItemAmountTry(item) : item.amountTry;
          nextAccounts = adjustAccountListByDelta(
            nextAccounts,
            item.accountId,
            'income',
            effAmt,
            next === 'received' ? 1 : -1,
            state.rates
          );
        }
        return { ...item, status: next };
      }),
      accounts: nextAccounts,
    };
    notify();
    if (becameReceived && App.ThemeFx) App.ThemeFx.triggerSparkle();
  }

  function setPrimaryIncome(id) {
    let primaryDay = state.payday;
    const nextItems = state.incomeItems.map((item) => {
      const isPrim = item.id === id;
      if (isPrim && item.dayOfMonth) primaryDay = item.dayOfMonth;
      return { ...item, isPrimary: isPrim };
    });
    state = { ...state, incomeItems: nextItems, payday: primaryDay };
    notify();
  }

  function deleteIncomeItem(id) {
    const list = state.incomeItems || [];
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const removed = { ...list[idx] };
    const prevPrimaryId = (list.find((i) => i.isPrimary) || {}).id || null;
    let remaining = list.filter((item) => item.id !== id);
    if (remaining.length > 0 && !remaining.some((i) => i.isPrimary)) {
      remaining = remaining.map((item, i) => ({
        ...item,
        isPrimary: i === 0,
      }));
    }
    let nextAccounts = state.accounts || [];
    if (removed.status === 'received' && removed.accountId) {
      const effAmt = App.Cashflow ? App.Cashflow.getEffectiveItemAmountTry(removed) : removed.amountTry;
      nextAccounts = adjustAccountListByDelta(nextAccounts, removed.accountId, 'income', effAmt, -1, state.rates);
    }
    state = { ...state, incomeItems: remaining, accounts: nextAccounts };
    notify();
    return { item: removed, index: idx, prevPrimaryId };
  }

  function restoreIncomeItem(item, index, prevPrimaryId) {
    if (!item || !item.id) return;
    const list = (state.incomeItems || []).filter((i) => i.id !== item.id);
    const pos = Math.min(list.length, Math.max(0, Number(index) || 0));
    list.splice(pos, 0, item);
    const normalized = prevPrimaryId
      ? list.map((it) => ({ ...it, isPrimary: it.id === prevPrimaryId }))
      : list;
    let nextAccounts = state.accounts || [];
    if (item.status === 'received' && item.accountId) {
      const effAmt = App.Cashflow ? App.Cashflow.getEffectiveItemAmountTry(item) : item.amountTry;
      nextAccounts = adjustAccountListByDelta(nextAccounts, item.accountId, 'income', effAmt, 1, state.rates);
    }
    state = { ...state, incomeItems: normalized, accounts: nextAccounts };
    notify();
  }

  // Kategori Eylemleri
  function addCategory(name, color, icon) {
    const newCat = {
      id: App.Utils.createId('cat'),
      name: name.trim() || tt('storeMsg.defaultCategoryName'),
      color: color || App.Defaults.CATEGORY_COLORS[0],
      icon: icon || 'tag',
    };
    state = { ...state, categories: [...state.categories, newCat] };
    notify();
  }

  function updateCategory(id, updates) {
    state = {
      ...state,
      categories: state.categories.map((cat) =>
        cat.id === id
          ? {
              ...cat,
              name: (updates.name || '').trim() || cat.name,
              color: updates.color || cat.color,
              icon: updates.icon || cat.icon,
            }
          : cat
      ),
    };
    notify();
  }

  function deleteCategory(id) {
    if (state.categories.length <= 1) return false;
    const remaining = state.categories.filter((c) => c.id !== id);
    const fallbackId =
      (remaining.find((c) => c.id === 'cat_diger') || remaining[0]).id;
    const updatedExpenses = state.expenses.map((exp) =>
      exp.categoryId === id ? { ...exp, categoryId: fallbackId } : exp
    );
    const nextLimits = { ...(state.categoryLimits || {}) };
    delete nextLimits[id];
    state = {
      ...state,
      categories: remaining,
      categoryLimits: nextLimits,
      expenses: updatedExpenses,
    };
    notify();
    return true;
  }

  // Faz 11: Kategori Bazlı Esnek Limitler (Dijital Zarf)
  function setCategoryLimit(categoryId, limitTry) {
    if (!categoryId) return;
    const nextLimits = { ...(state.categoryLimits || {}) };
    const val = Number(limitTry);
    if (Number.isFinite(val) && val > 0) {
      nextLimits[categoryId] = Math.round(val * 100) / 100;
    } else {
      delete nextLimits[categoryId];
    }
    state = { ...state, categoryLimits: nextLimits };
    notify();
  }

  function setCategoryLimitsMap(nextMap) {
    const cleaned = {};
    if (nextMap && typeof nextMap === 'object') {
      Object.keys(nextMap).forEach((k) => {
        const val = Number(nextMap[k]);
        if (k && Number.isFinite(val) && val > 0) {
          cleaned[k] = Math.round(val * 100) / 100;
        }
      });
    }
    state = { ...state, categoryLimits: cleaned };
    notify();
  }

  // Gider / Harcama Eylemleri
  function addExpense(payload) {
    const needIds = App.Defaults.NEED_CATEGORY_IDS || [];
    const catId = payload.categoryId || state.categories[0].id;
    const newExpense = {
      id: App.Utils.createId('exp'),
      title: (payload.title || '').trim() || tt('storeMsg.defaultExpenseName'),
      amountTry: Math.max(0, Number(payload.amountTry) || 0),
      categoryId: catId,
      date: payload.date || App.Utils.getTodayIso(),
      note: (payload.note || '').trim(),
      tagId: payload.tagId || '',
      status: payload.status === 'upcoming' ? 'upcoming' : 'paid',
      priority:
        payload.priority === 'critical' || payload.priority === 'flexible'
          ? payload.priority
          : needIds.includes(catId)
          ? 'critical'
          : 'flexible',
      accountId: typeof payload.accountId === 'string' ? payload.accountId : '',
      wasCreditCard: Boolean(payload.wasCreditCard),
      isRecurring: Boolean(payload.isRecurring),
      cardInstallmentId: typeof payload.cardInstallmentId === 'string' ? payload.cardInstallmentId : '',
      installmentNumber: Math.max(0, parseInt(payload.installmentNumber, 10) || 0),
      installmentCount: Math.max(0, parseInt(payload.installmentCount, 10) || 0),
    };
    let nextAccounts = state.accounts || [];
    if (newExpense.status === 'paid' && newExpense.accountId) {
      nextAccounts = adjustAccountListByDelta(
        nextAccounts,
        newExpense.accountId,
        'expense',
        newExpense.amountTry,
        1,
        state.rates
      );
    }
    state = { ...state, expenses: [newExpense, ...state.expenses], accounts: nextAccounts };
    notify();
  }

  function updateExpense(id, payload) {
    let nextAccounts = state.accounts || [];
    const nextExpenses = state.expenses.map((exp) => {
      if (exp.id !== id) return exp;
      const updated = {
        ...exp,
        title: (payload.title || '').trim() || exp.title,
        amountTry: Math.max(0, Number(payload.amountTry) || 0),
        categoryId: payload.categoryId || exp.categoryId,
        date: payload.date || exp.date,
        note: (payload.note || '').trim(),
        tagId: payload.tagId != null ? payload.tagId : exp.tagId || '',
        status:
          payload.status === 'upcoming' || payload.status === 'paid'
            ? payload.status
            : exp.status || 'paid',
        priority:
          payload.priority === 'critical' || payload.priority === 'flexible'
            ? payload.priority
            : exp.priority || 'flexible',
        accountId: payload.accountId != null ? String(payload.accountId) : exp.accountId || '',
        isRecurring: payload.isRecurring !== undefined ? Boolean(payload.isRecurring) : Boolean(exp.isRecurring),
      };
      if (exp.status !== 'upcoming' && exp.accountId) {
        nextAccounts = adjustAccountListByDelta(nextAccounts, exp.accountId, 'expense', exp.amountTry, -1, state.rates);
      }
      if (updated.status !== 'upcoming' && updated.accountId) {
        nextAccounts = adjustAccountListByDelta(
          nextAccounts,
          updated.accountId,
          'expense',
          updated.amountTry,
          1,
          state.rates
        );
      }
      return updated;
    });
    state = { ...state, expenses: nextExpenses, accounts: nextAccounts };
    notify();
  }

  function toggleExpenseStatus(id) {
    let becamePaid = false;
    let nextAccounts = state.accounts || [];
    state = {
      ...state,
      expenses: state.expenses.map((e) => {
        if (e.id !== id) return e;
        const next = e.status === 'upcoming' ? 'paid' : 'upcoming';
        if (next === 'paid') becamePaid = true;
        if (e.accountId) {
          nextAccounts = adjustAccountListByDelta(
            nextAccounts,
            e.accountId,
            'expense',
            e.amountTry,
            next === 'paid' ? 1 : -1,
            state.rates
          );
        }
        return { ...e, status: next };
      }),
      accounts: nextAccounts,
    };
    notify();
    if (becamePaid && App.ThemeFx) App.ThemeFx.triggerSparkle();
  }

  function toggleSubscriptionPaymentStatus(id) {
    let becamePaid = false;
    state = {
      ...state,
      subscriptions: (state.subscriptions || []).map((s) => {
        if (s.id !== id) return s;
        const next = s.paymentStatus === 'paid' ? 'upcoming' : 'paid';
        if (next === 'paid') becamePaid = true;
        return { ...s, paymentStatus: next };
      }),
    };
    notify();
    if (becamePaid && App.ThemeFx) App.ThemeFx.triggerSparkle();
  }

  function toggleInstallmentPaymentStatus(id) {
    let becamePaid = false;
    state = {
      ...state,
      installments: (state.installments || []).map((i) => {
        if (i.id !== id) return i;
        const next = i.paymentStatus === 'paid' ? 'upcoming' : 'paid';
        if (next === 'paid') becamePaid = true;
        return { ...i, paymentStatus: next };
      }),
    };
    notify();
    if (becamePaid && App.ThemeFx) App.ThemeFx.triggerSparkle();
  }

  function toggleItemPriority(kind, id) {
    const flip = (p) => (p === 'critical' ? 'flexible' : 'critical');
    if (kind === 'expense') {
      state = {
        ...state,
        expenses: state.expenses.map((e) => (e.id === id ? { ...e, priority: flip(e.priority) } : e)),
      };
    } else if (kind === 'subscription') {
      state = {
        ...state,
        subscriptions: (state.subscriptions || []).map((s) =>
          s.id === id ? { ...s, priority: flip(s.priority) } : s
        ),
      };
    } else if (kind === 'installment') {
      state = {
        ...state,
        installments: (state.installments || []).map((i) =>
          i.id === id ? { ...i, priority: flip(i.priority) } : i
        ),
      };
    }
    notify();
  }

  // Geciken / Eksik Gelir Erteleme
  function postponeIncome(id, daysToAdd) {
    const add = Math.max(1, parseInt(daysToAdd, 10) || 3);
    const d = new Date();
    d.setDate(d.getDate() + add);
    const nextIso =
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0');
    const nextDay = d.getDate();

    if (id === 'single_income') {
      state = { ...state, payday: nextDay };
      notify();
      return;
    }
    state = {
      ...state,
      incomeItems: state.incomeItems.map((item) =>
        item.id === id ? { ...item, dayOfMonth: nextDay, anchorDate: nextIso } : item
      ),
    };
    notify();
  }

  // Tampon / Kıt Günler Kavanozu Eylemleri
  function getBufferLiveValueTry(bufObj, ratesObj) {
    const b = bufObj || state.buffer || { balanceTry: 0, assetType: 'TRY', assetAmount: 0 };
    const at = b.assetType || 'TRY';
    if (at !== 'TRY') {
      const unit = App.Utils.getAssetUnitTry(at, ratesObj || state.rates);
      return (Number(b.assetAmount) || 0) * unit;
    }
    return Number(b.balanceTry) || 0;
  }

  function getGoalLiveSavedTry(goal, ratesObj) {
    if (!goal) return 0;
    const at = goal.assetType || 'TRY';
    if (at !== 'TRY') {
      const unit = App.Utils.getAssetUnitTry(at, ratesObj || state.rates);
      return (Number(goal.assetAmount) || 0) * unit;
    }
    return Number(goal.savedTry) || 0;
  }

  function setBufferAsset(assetType, assetAmount) {
    const valid = ['TRY', 'USD', 'EUR', 'GOLD'];
    const nextType = valid.includes(assetType) ? assetType : 'TRY';
    const cur = state.buffer || { balanceTry: 0, periodNetTry: 0, assetType: 'TRY', assetAmount: 0, history: [] };
    const unit = App.Utils.getAssetUnitTry(nextType, state.rates);
    const curTry = getBufferLiveValueTry(cur, state.rates);
    let nextAmt = Number(assetAmount);
    if (!Number.isFinite(nextAmt) || nextAmt < 0) {
      nextAmt = nextType === 'TRY' ? 0 : Math.round((curTry / unit) * 100) / 100;
    }
    const nextTry = nextType === 'TRY' ? (Number.isFinite(Number(assetAmount)) ? Math.max(0, Number(assetAmount)) : curTry) : nextAmt * unit;
    state = {
      ...state,
      buffer: {
        ...cur,
        assetType: nextType,
        assetAmount: nextType === 'TRY' ? 0 : nextAmt,
        balanceTry: nextTry,
      },
    };
    notify();
  }

  function depositToBuffer(amountTry, note) {
    const amt = Math.max(0, Number(amountTry) || 0);
    if (amt <= 0) return;
    const cur = state.buffer || { balanceTry: 0, periodNetTry: 0, assetType: 'TRY', assetAmount: 0, history: [] };
    const at = cur.assetType || 'TRY';
    const unit = App.Utils.getAssetUnitTry(at, state.rates);
    const curTry = getBufferLiveValueTry(cur, state.rates);
    const nextTry = curTry + amt;
    const nextAssetAmt = at !== 'TRY' ? (Number(cur.assetAmount) || 0) + amt / unit : 0;
    const entry = {
      id: App.Utils.createId('buf'),
      type: 'deposit',
      amountTry: amt,
      note: (note || '').trim() || tt('storeMsg.bufferDepositNote'),
      date: App.Utils.getTodayIso(),
    };
    state = {
      ...state,
      buffer: {
        ...cur,
        assetType: at,
        assetAmount: nextAssetAmt,
        balanceTry: nextTry,
        periodNetTry: (Number(cur.periodNetTry) || 0) + amt,
        history: [entry, ...(cur.history || [])].slice(0, 30),
      },
    };
    notify();
    if (App.ThemeFx) App.ThemeFx.triggerSparkle();
  }

  function withdrawFromBuffer(amountTry, note) {
    const cur = state.buffer || { balanceTry: 0, periodNetTry: 0, assetType: 'TRY', assetAmount: 0, history: [] };
    const at = cur.assetType || 'TRY';
    const unit = App.Utils.getAssetUnitTry(at, state.rates);
    const maxAvail = Math.max(0, getBufferLiveValueTry(cur, state.rates));
    const amt = Math.min(maxAvail, Math.max(0, Number(amountTry) || 0));
    if (amt <= 0) return false;
    const nextTry = Math.max(0, maxAvail - amt);
    const nextAssetAmt = at !== 'TRY' ? Math.max(0, (Number(cur.assetAmount) || 0) - amt / unit) : 0;
    const entry = {
      id: App.Utils.createId('buf'),
      type: 'withdraw',
      amountTry: amt,
      note: (note || '').trim() || tt('storeMsg.bufferWithdrawNote'),
      date: App.Utils.getTodayIso(),
    };
    state = {
      ...state,
      buffer: {
        ...cur,
        assetType: at,
        assetAmount: nextAssetAmt,
        balanceTry: nextTry,
        periodNetTry: (Number(cur.periodNetTry) || 0) - amt,
        history: [entry, ...(cur.history || [])].slice(0, 30),
      },
    };
    notify();
    if (App.ThemeFx) App.ThemeFx.triggerSparkle();
    return true;
  }

  function setFocusView(view) {
    if (!['overview', 'today', 'plan', 'assets'].includes(view)) return;
    state = { ...state, focusView: view };
    notify(true);
  }

  function toggleNetWorthIncludeJars(val) {
    const next = typeof val === 'boolean' ? val : !Boolean(state.netWorthIncludeJars);
    state = { ...state, netWorthIncludeJars: next };
    notify();
  }

  function updateAiConfig(updates) {
    state = {
      ...state,
      aiConfig: {
        ...(state.aiConfig || App.Defaults.createInitialState().aiConfig),
        ...updates,
      },
    };
    notify();
  }

  function clearAiKey() {
    updateAiConfig({ apiKey: '' });
  }

  // Dönem Kapat / Yeni Döneme Geç (Faz 4: Zengin Dönem Kapanış Karnesi)
  function closeCurrentPeriod(options) {
    const opts = options || {};
    const inc = getIncomeStatusTotals();
    const pay = getPaymentBreakdown();
    const totalExp = getTotalExpensesTry();
    const breakdown = getBudgetBreakdown();
    const topCat = breakdown.categoryFlows[0] || null;

    // Planlı / Keyfi / Zorunlu etiket dağılımı
    let plannedTry = 0;
    let keyfiTry = 0;
    let essentialTry = 0;
    state.expenses.forEach((e) => {
      const amt = Number(e.amountTry) || 0;
      if (e.tagId === 'tag_planli') plannedTry += amt;
      else if (e.tagId === 'tag_keyfi') keyfiTry += amt;
      else if (e.tagId === 'tag_zorunlu') essentialTry += amt;
    });

    const expBase = Math.max(totalExp, 1);
    const plannedPct = totalExp > 0 ? Math.round((plannedTry / expBase) * 100) : 0;
    const discretionaryPct = totalExp > 0 ? Math.round((keyfiTry / expBase) * 100) : 0;
    const essentialPct = totalExp > 0 ? Math.round((essentialTry / expBase) * 100) : 0;

    // Gerçekleşme oranları (Alındı / Bekleniyor & Ödendi / Sıradaki)
    const incomeRealizationPct =
      inc.totalTry > 0 ? Math.round((inc.receivedTry / inc.totalTry) * 100) : 0;
    const paymentRealizationPct =
      totalExp > 0 ? Math.round((pay.paidTry / totalExp) * 100) : 0;

    // Sızıntı özeti (eşik altı küçük harcamalar)
    const leakThreshold = Number(state.leakThresholdTry) || 250;
    const smallExps = state.expenses.filter(
      (e) => (Number(e.amountTry) || 0) > 0 && (Number(e.amountTry) || 0) <= leakThreshold
    );
    const smallTotalTry = smallExps.reduce((s, e) => s + (Number(e.amountTry) || 0), 0);
    const titleCounts = {};
    smallExps.forEach((e) => {
      const k = (e.title || tt('storeMsg.defaultExpenseName')).trim();
      titleCounts[k] = (titleCounts[k] || 0) + (Number(e.amountTry) || 0);
    });
    const topLeakEntry = Object.entries(titleCounts).sort((a, b) => b[1] - a[1])[0] || null;

    const label =
      (opts.label || '').trim() ||
      new Intl.DateTimeFormat(getLoc(), { month: 'long', year: 'numeric' }).format(new Date());

    const report = {
      id: App.Utils.createId('per'),
      label,
      closedAt: App.Utils.getTodayIso(),
      totalIncomeTry: inc.totalTry,
      receivedIncomeTry: inc.receivedTry,
      expectedIncomeTry: inc.expectedTry,
      incomeRealizationPct,
      totalExpensesTry: totalExp,
      paidTry: pay.paidTry,
      upcomingTry: pay.upcomingTry,
      paymentRealizationPct,
      plannedPct,
      discretionaryPct,
      essentialPct,
      topCategoryName: topCat ? topCat.name : '',
      topCategoryAmountTry: topCat ? topCat.amountTry : 0,
      topCategoryPct: topCat ? Math.round(topCat.percentOfIncome || topCat.percentOfExpenses || 0) : 0,
      categoryTotalsTry: breakdown.categoryFlows.reduce((acc, c) => {
        if (c && c.name && c.amountTry > 0) acc[c.name] = Math.round(c.amountTry * 100) / 100;
        return acc;
      }, {}),
      itemBaselinesTry: (function () {
        const map = {};
        const norm = (t) =>
          String(t || '')
            .toLocaleLowerCase(getLoc())
            .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        (state.expenses || []).forEach((e) => {
          const k = norm(e.title);
          const amt = Number(e.amountTry) || 0;
          if (k && amt > 0) map[k] = Math.round(amt * 100) / 100;
        });
        (state.subscriptions || [])
          .filter((s) => s.active)
          .forEach((s) => {
            const k = norm(s.name);
            const amt = Number(s.amountTry) || 0;
            if (k && amt > 0) map[k] = Math.round(amt * 100) / 100;
          });
        return map;
      })(),
      smallLeakTotalTry: smallTotalTry,
      smallLeakCount: smallExps.length,
      topLeakTitle: topLeakEntry ? topLeakEntry[0] : '',
      bufferBalanceTry: Number(state.buffer && state.buffer.balanceTry) || 0,
      bufferPeriodNetTry: pay.bufferPeriodNetTry,
      netChangeTry: inc.receivedTry - pay.paidTry,
    };

    // Faz 6: Artan nakit yönlendirme (Tampon / Hedef / Borç / Yeni Döneme Devir)
    const surplusAction = opts.surplusAction || 'none';
    const surplusTry = Math.max(0, Number(opts.surplusTry) || 0);
    const todayIso = App.Utils.getTodayIso();

    let nextBuffer = {
      ...(state.buffer || { balanceTry: 0, history: [] }),
      periodNetTry: 0,
    };
    let nextGoals = (state.goals || []).map((g) => ({ ...g }));
    let nextDebts = (state.debts || []).map((d) => ({ ...d }));

    if (surplusTry > 0) {
      if (surplusAction === 'buffer') {
        const at = nextBuffer.assetType || 'TRY';
        const unit = App.Utils.getAssetUnitTry(at, state.rates);
        const curTry = getBufferLiveValueTry(nextBuffer, state.rates);
        const nextAssetAmt =
          at !== 'TRY' && unit > 0 ? (Number(nextBuffer.assetAmount) || 0) + surplusTry / unit : 0;
        const nextBalTry = at !== 'TRY' && unit > 0 ? nextAssetAmt * unit : curTry + surplusTry;
        const entry = {
          id: App.Utils.createId('buf'),
          type: 'deposit',
          amountTry: surplusTry,
          note: tt('storeMsg.periodSurplusNote', { label }),
          date: todayIso,
        };
        nextBuffer = {
          ...nextBuffer,
          assetType: at,
          assetAmount: nextAssetAmt,
          balanceTry: nextBalTry,
          periodNetTry: 0,
          history: [entry, ...(nextBuffer.history || [])].slice(0, 30),
        };
      } else if (surplusAction === 'goal' && opts.surplusGoalId) {
        nextGoals = nextGoals.map((g) => {
          if (g.id !== opts.surplusGoalId) return g;
          const at = g.assetType || 'TRY';
          const unit = App.Utils.getAssetUnitTry(at, state.rates);
          if (at !== 'TRY' && unit > 0) {
            const nextUnits = (Number(g.assetAmount) || 0) + surplusTry / unit;
            return { ...g, assetAmount: nextUnits, savedTry: nextUnits * unit };
          }
          return { ...g, savedTry: (Number(g.savedTry) || 0) + surplusTry };
        });
      } else if (surplusAction === 'debt' && opts.surplusDebtId) {
        nextDebts = nextDebts.map((d) =>
          d.id === opts.surplusDebtId
            ? { ...d, remainingTry: Math.max(0, (Number(d.remainingTry) || 0) - surplusTry) }
            : d
        );
      }
    }

    // Kapanan (0 kalan) borçları yeni dönemde temizle (isteğe bağlı dropClearedDebts varsayılan true)
    if (opts.dropClearedDebts !== false) {
      nextDebts = nextDebts.filter((d) => (Number(d.remainingTry) || 0) > 0);
    }

    // Dönem karnesine güncel tampon bakiyesini ve Faz 10 Net Servet değerini (yalnızca eldeki varlıklar − borçlar) yansıt
    report.bufferBalanceTry = getBufferLiveValueTry(nextBuffer, state.rates);
    const closedAccountsAssetsTry = (state.accounts || []).reduce(
      (s, a) => s + getAccountLiveValueTry(a, state.rates),
      0
    );
    const closedGoalsTry = nextGoals.reduce((s, g) => s + getGoalLiveSavedTry(g, state.rates), 0);
    const closedJarsTry = report.bufferBalanceTry + closedGoalsTry;
    const closedActiveDebtsTry = nextDebts.reduce((s, d) => s + (Number(d.remainingTry) || 0), 0);
    const closedCardFutureTry = (state.cardInstallments || []).reduce(
      (s, ci) => s + getCardInstallmentFutureBlockedTry(ci, state.expenses),
      0
    );
    const closedCardDebtsTry =
      (state.accounts || [])
        .filter((a) => a.type === 'credit_card')
        .reduce((s, a) => s + (Number(a.debtTry) || 0), 0) + closedCardFutureTry;
    const includeJarsFlag = state.netWorthIncludeJars !== false;
    report.netWorthTry =
      closedAccountsAssetsTry +
      (includeJarsFlag ? closedJarsTry : 0) -
      closedActiveDebtsTry -
      closedCardDebtsTry;

    const carryRecurringIds = Array.isArray(opts.carryRecurringExpenseIds) ? opts.carryRecurringExpenseIds : null;
    const carryCardInstIds = Array.isArray(opts.carryCardInstIds) ? opts.carryCardInstIds : null;
    function shiftIsoOneMonth(isoStr) {
      const p = String(isoStr || todayIso).split('-');
      if (p.length !== 3) return todayIso;
      const y = Number(p[0]) || new Date().getFullYear();
      const m = (Number(p[1]) || 1) - 1;
      const d = Number(p[2]) || 1;
      const targetYear = m === 11 ? y + 1 : y;
      const targetMonth = (m + 1) % 12;
      const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
      const clamped = Math.min(d, lastDay);
      return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
    }

    // Kredi kartı taksit planlarını bir sonraki döneme ilerlet (kuruş farkını son taksitte kapat)
    let nextAccounts = (state.accounts || []).map((a) => ({ ...a }));
    const nextCardInstallments = [];
    const newPeriodCardInstExpenses = [];
    (state.cardInstallments || []).forEach((ci) => {
      const rem = Math.max(0, parseInt(ci.remainingInstallments, 10) || 0);
      if (rem <= 0) return; // Son taksidi bitmiş plan yeni döneme taşınmaz
      const keep = carryCardInstIds ? carryCardInstIds.includes(ci.id) : true;
      if (!keep) return;

      const totalCount = Math.max(2, parseInt(ci.installmentCount, 10) || 2);
      const nextCurrent = Math.min(totalCount, (parseInt(ci.currentInstallment, 10) || 1) + 1);
      const nextRemaining = Math.max(0, rem - 1);
      const paidBefore = (nextCurrent - 1) * (Number(ci.monthlyAmountTry) || 0);
      const instAmt =
        nextRemaining === 0 && Number(ci.totalAmountTry) > 0
          ? Math.max(0.01, Math.round((Number(ci.totalAmountTry) - paidBefore) * 100) / 100)
          : Math.max(0.01, Number(ci.monthlyAmountTry) || 0);

      const newExpId = App.Utils.createId('exp');
      const cardStatus = opts.resetPayments ? 'upcoming' : 'paid';
      newPeriodCardInstExpenses.push({
        id: newExpId,
        title: ci.title,
        amountTry: instAmt,
        categoryId: ci.categoryId || 'cat_diger',
        date: todayIso,
        note: tt('storeMsg.cardInstNote', { cur: nextCurrent, total: totalCount }),
        tagId: ci.tagId || '',
        status: cardStatus,
        priority: ci.priority === 'critical' ? 'critical' : 'flexible',
        accountId: ci.accountId,
        wasCreditCard: true,
        isRecurring: false,
        cardInstallmentId: ci.id,
        installmentNumber: nextCurrent,
        installmentCount: totalCount,
      });

      // Gelecek bloke instAmt azalırken dönem borcu instAmt artar (Net Servet kesintisiz kalır)
      if (cardStatus === 'paid' && ci.accountId) {
        nextAccounts = adjustAccountListByDelta(nextAccounts, ci.accountId, 'expense', instAmt, 1, state.rates);
      }

      nextCardInstallments.push({
        ...ci,
        currentInstallment: nextCurrent,
        remainingInstallments: nextRemaining,
        currentExpenseId: newExpId,
      });
    });

    const carriedRecurringExpenses = opts.clearExpenses
      ? (state.expenses || [])
          .filter((e) => !e.cardInstallmentId && e.isRecurring && (carryRecurringIds ? carryRecurringIds.includes(e.id) : true))
          .map((e) => ({
            ...e,
            id: App.Utils.createId('exp'),
            date: shiftIsoOneMonth(e.date),
            status: opts.resetPayments ? 'upcoming' : e.status,
            isRecurring: true,
          }))
      : (state.expenses || []).filter((e) => !e.cardInstallmentId);
    const nextExpenses = opts.clearExpenses
      ? [...newPeriodCardInstExpenses, ...carriedRecurringExpenses]
      : [...newPeriodCardInstExpenses, ...carriedRecurringExpenses];

    const carrySubIds = Array.isArray(opts.carrySubIds) ? opts.carrySubIds : null;
    const nextSubs = (state.subscriptions || []).map((s) => {
      const keepActive = carrySubIds ? carrySubIds.includes(s.id) : s.active;
      return {
        ...s,
        active: keepActive,
        paymentStatus: opts.resetPayments ? 'upcoming' : s.paymentStatus,
      };
    });

    const carryInstIds = Array.isArray(opts.carryInstIds) ? opts.carryInstIds : null;
    const nextInst = (state.installments || []).map((i) => {
      if (i.type === 'installment' && i.active) {
        const nextRem = Math.max(0, (Number(i.remainingMonths) || 0) - 1);
        const keepActive = nextRem > 0 && (carryInstIds ? carryInstIds.includes(i.id) : true);
        return {
          ...i,
          remainingMonths: nextRem,
          active: keepActive,
          paymentStatus: opts.resetPayments ? 'upcoming' : i.paymentStatus,
        };
      }
      const keepActive = carryInstIds ? carryInstIds.includes(i.id) : i.active;
      return {
        ...i,
        active: keepActive,
        paymentStatus: opts.resetPayments ? 'upcoming' : i.paymentStatus,
      };
    });

    let nextIncomes = opts.resetIncomeStatus
      ? state.incomeItems.map((i) => ({ ...i, status: 'expected' }))
      : state.incomeItems;

    let nextSingleStatus = opts.resetIncomeStatus ? 'expected' : state.singleIncomeStatus;
    if (surplusTry > 0 && surplusAction === 'carry') {
      if (state.incomeMode === 'items') {
        nextIncomes = [
          ...nextIncomes,
          {
            id: App.Utils.createId('inc'),
            title: tt('storeMsg.carryOverTitle'),
            amountType: 'fixed',
            amountTry: surplusTry,
            minAmountTry: 0,
            maxAmountTry: 0,
            frequency: 'once',
            dayOfMonth: new Date().getDate(),
            anchorDate: todayIso,
            weekendRule: 'none',
            status: 'received',
            isPrimary: false,
          },
        ];
      } else {
        // Tek gelir modunda devir nakdini Tampon'a değil, yeni döneme hazır bakiye olarak işaretle
        nextSingleStatus = 'received';
      }
    }

    state = {
      ...state,
      singleIncomeStatus: nextSingleStatus,
      incomeItems: nextIncomes,
      expenses: nextExpenses,
      subscriptions: nextSubs,
      installments: nextInst,
      goals: nextGoals,
      debts: nextDebts,
      accounts: nextAccounts,
      cardInstallments: nextCardInstallments,
      buffer: nextBuffer,
      cardPaymentsPeriodTry: 0,
      periodHistory: [report, ...(state.periodHistory || [])].slice(0, 24),
    };
    notify();
    return report;
  }

  // Harcama Etiketleri
  function getTagById(id) {
    if (!id) return null;
    return (state.tags || []).find((t) => t.id === id) || null;
  }

  function addCustomTag(name, color) {
    const clean = (name || '').trim();
    if (!clean) return null;
    const existing = (state.tags || []).find(
      (t) => t.name.toLowerCase() === clean.toLowerCase()
    );
    if (existing) return existing;
    const palette = App.Defaults.CATEGORY_COLORS;
    const tag = {
      id: App.Utils.createId('tag'),
      name: clean,
      color: color || palette[(state.tags || []).length % palette.length],
    };
    state = { ...state, tags: [...(state.tags || []), tag] };
    notify();
    return tag;
  }

  // Hazır Hayat Profili Uygulama (mode: 'settings_only' | 'full_sample')
  function applyLifeProfile(profileId, mode) {
    const profile = (App.Defaults.LIFE_PROFILES || []).find((p) => p.id === profileId);
    if (!profile) return false;

    const nextModules = {
      ...(state.modules || {}),
      ...(profile.recommendedModules || {}),
    };

    if (mode === 'settings_only') {
      state = {
        ...state,
        budgetModel: profile.budgetModel,
        savingsTargetPct: profile.savingsTargetPct,
        modules: nextModules,
      };
      notify();
      return true;
    }

    // Örnek verilerle taslak başlat (mevcut tema, para birimi ve kurlar korunur)
    const today = App.Utils.getTodayIso();
    const needIds = App.Defaults.NEED_CATEGORY_IDS || [];
    const sampleExpenses = profile.sampleExpenses.map((e) => ({
      id: App.Utils.createId('exp'),
      title: e.title,
      amountTry: e.amountTry,
      categoryId: e.categoryId,
      date: today,
      note: '',
      tagId: e.tagId || '',
      status: e.status === 'upcoming' ? 'upcoming' : 'paid',
      priority: needIds.includes(e.categoryId) ? 'critical' : 'flexible',
    }));
    const sampleSubs = profile.sampleSubscriptions.map((s) => ({
      id: App.Utils.createId('sub'),
      paymentStatus: s.paymentStatus === 'paid' ? 'paid' : 'upcoming',
      priority: 'flexible',
      ...s,
    }));

    const isMulti = profile.incomeMode === 'items' && Array.isArray(profile.sampleIncomeItems) && profile.sampleIncomeItems.length > 0;
    const nextIncomeItems = isMulti
      ? (App.Migrations && App.Migrations.sanitizeIncomeItems
          ? App.Migrations.sanitizeIncomeItems(profile.sampleIncomeItems, profile.payday)
          : profile.sampleIncomeItems)
      : state.incomeItems;

    const bufAmt = Number(profile.sampleBufferTry) || 0;

    state = {
      ...state,
      payday: profile.payday,
      budgetModel: profile.budgetModel,
      savingsTargetPct: profile.savingsTargetPct,
      incomeMode: isMulti ? 'items' : 'single',
      singleIncomeTry: isMulti ? 0 : profile.sampleIncomeTry,
      singleIncomeStatus: 'received',
      incomeItems: nextIncomeItems,
      expenses: sampleExpenses,
      subscriptions: sampleSubs,
      buffer:
        bufAmt > 0
          ? {
              balanceTry: bufAmt,
              periodNetTry: 0,
              history: [
                { id: App.Utils.createId('buf'), type: 'deposit', amountTry: bufAmt, note: tt('storeMsg.profileInitBufferNote'), date: today },
              ],
            }
          : state.buffer,
      modules: nextModules,
    };
    notify();
    return true;
  }

  function replaceStateDirect(nextRawState) {
    state = App.Migrations ? App.Migrations.migrateState(nextRawState, false) : nextRawState;
    notify(true);
  }

  function applyQuickOnboarding(opts) {
    const o = opts || {};
    const validCur = ['TRY', 'USD', 'EUR'].includes(o.currency) ? o.currency : state.currency || 'TRY';
    const safePayday = Math.min(31, Math.max(1, parseInt(o.payday, 10) || 15));
    const incTry = Math.max(0, Number(o.singleIncomeTry) || 0);
    state = {
      ...state,
      currency: validCur,
      payday: safePayday,
      incomeMode: 'single',
      singleIncomeTry: incTry,
      singleIncomeStatus: 'received',
    };
    notify();
  }

  // 2 Aşamalı İlk Karşılama Sihirbazı — Mevcut kayıtları koruyarak tek atomik yazım
  function applyOnboardingWizard(payload) {
    const p = payload && typeof payload === 'object' ? payload : {};
    const profileType = ['salary', 'student', 'freelance', 'mixed'].includes(p.profileType)
      ? p.profileType
      : 'salary';
    const safePayday = Math.min(31, Math.max(1, parseInt(p.payday, 10) || state.payday || 15));
    const todayIso = App.Utils.getTodayIso();
    const nowIso = new Date().toISOString();
    const validCatIds = (state.categories || []).map((c) => c.id);
    const defaultCatId = validCatIds[0] || 'cat_diger';

    const cleanIncomes = (Array.isArray(p.incomes) ? p.incomes : [])
      .map((item) => ({
        title: String((item && item.title) || '').trim() || tt('storeMsg.defaultIncomeShort'),
        amountTry: Math.max(0, Number(item && item.amountTry) || 0),
        dayOfMonth: Math.min(31, Math.max(1, parseInt(item && item.dayOfMonth, 10) || safePayday)),
      }))
      .filter((item) => item.amountTry > 0);

    let nextIncomeMode = state.incomeMode;
    let nextSingleIncomeTry = Number(state.singleIncomeTry) || 0;
    let nextSingleIncomeStatus = state.singleIncomeStatus || 'received';
    let nextIncomeItems = Array.isArray(state.incomeItems) ? state.incomeItems.slice() : [];

    if (cleanIncomes.length === 1 && state.incomeMode === 'single' && nextSingleIncomeTry <= 0) {
      nextIncomeMode = 'single';
      nextSingleIncomeTry = cleanIncomes[0].amountTry;
      nextSingleIncomeStatus = 'received';
      const hasDefaultAna = nextIncomeItems.some((i) => i && i.id === 'inc_ana');
      if (hasDefaultAna) {
        nextIncomeItems = nextIncomeItems.map((i) =>
          i && i.id === 'inc_ana'
            ? {
                ...i,
                title: cleanIncomes[0].title,
                amountTry: cleanIncomes[0].amountTry,
                dayOfMonth: cleanIncomes[0].dayOfMonth,
                status: 'received',
                isPrimary: true,
              }
            : i
        );
      } else {
        nextIncomeItems = [
          {
            id: App.Utils.createId('inc'),
            title: cleanIncomes[0].title,
            amountType: profileType === 'freelance' ? 'variable' : 'fixed',
            amountTry: cleanIncomes[0].amountTry,
            minAmountTry: 0,
            maxAmountTry: 0,
            frequency: 'monthly',
            dayOfMonth: cleanIncomes[0].dayOfMonth,
            anchorDate: '',
            weekendRule: 'none',
            status: 'received',
            isPrimary: true,
            accountId: '',
          },
        ];
      }
    } else if (cleanIncomes.length > 0) {
      nextIncomeMode = 'items';
      const existingNonZero = nextIncomeItems.filter((i) => i && (Number(i.amountTry) || 0) > 0);
      const hasPrimary = existingNonZero.some((i) => i.isPrimary);
      const addedItems = cleanIncomes.map((inc, idx) => ({
        id: App.Utils.createId('inc'),
        title: inc.title,
        amountType: profileType === 'freelance' ? 'variable' : 'fixed',
        amountTry: inc.amountTry,
        minAmountTry: 0,
        maxAmountTry: 0,
        frequency: 'monthly',
        dayOfMonth: inc.dayOfMonth,
        anchorDate: '',
        weekendRule: 'none',
        status: 'received',
        isPrimary: !hasPrimary && idx === 0,
        accountId: '',
      }));
      // Eski tekil gelir varsa kaybolmasın diye koru
      if (
        state.incomeMode === 'single' &&
        nextSingleIncomeTry > 0 &&
        existingNonZero.length === 0
      ) {
        existingNonZero.push({
          id: App.Utils.createId('inc'),
          title: tt('storeMsg.existingPrimaryIncome'),
          amountType: 'fixed',
          amountTry: nextSingleIncomeTry,
          minAmountTry: 0,
          maxAmountTry: 0,
          frequency: 'monthly',
          dayOfMonth: safePayday,
          anchorDate: '',
          weekendRule: 'none',
          status: nextSingleIncomeStatus,
          isPrimary: true,
          accountId: '',
        });
        addedItems.forEach((a) => {
          a.isPrimary = false;
        });
      }
      nextIncomeItems = [...existingNonZero, ...addedItems];
      if (!nextIncomeItems.some((i) => i.isPrimary) && nextIncomeItems[0]) {
        nextIncomeItems[0].isPrimary = true;
      }
    }

    const addedExpenses = (Array.isArray(p.fixedExpenses) ? p.fixedExpenses : [])
      .map((item) => {
        const amt = Math.max(0, Number(item && item.amountTry) || 0);
        const rawCat = item && item.categoryId;
        const catId = validCatIds.includes(rawCat) ? rawCat : defaultCatId;
        return {
          id: App.Utils.createId('exp'),
          title: String((item && item.title) || '').trim() || tt('storeMsg.defaultFixedExpense'),
          amountTry: amt,
          categoryId: catId,
          date: todayIso,
          note: '',
          tagId: 'tag_zorunlu',
          status: 'upcoming',
          priority: 'critical',
          accountId: '',
          wasCreditCard: false,
          isRecurring: true,
        };
      })
      .filter((e) => e.amountTry > 0);

    const validDebtTypes = ['credit_card', 'loan', 'personal'];
    const addedDebts = (Array.isArray(p.debts) ? p.debts : [])
      .map((item) => {
        const rem = Math.max(0, Number(item && item.remainingTry) || 0);
        const mon = Math.max(0, Number(item && item.monthlyPlannedTry) || 0);
        return {
          id: App.Utils.createId('debt'),
          title: String((item && item.title) || '').trim() || tt('storeMsg.defaultActiveDebt'),
          debtType: validDebtTypes.includes(item && item.debtType) ? item.debtType : 'credit_card',
          remainingTry: rem,
          monthlyPlannedTry: mon,
          monthlyInterestPct: 0,
          dueDay: safePayday,
          createdAt: nowIso,
        };
      })
      .filter((d) => d.remainingTry > 0);

    const addedSubs = (Array.isArray(p.subscriptions) ? p.subscriptions : [])
      .map((item) => {
        const name = String((item && item.name) || '').trim() || tt('storeMsg.defaultSubName');
        const amt = Math.max(0, Number(item && item.amountTry) || 0);
        const short =
          String((item && item.short) || '').trim() ||
          name
            .split(/\s+/)
            .map((w) => w[0] || '')
            .join('')
            .slice(0, 2)
            .toUpperCase();
        return {
          id: App.Utils.createId('sub'),
          templateId: (item && item.templateId) || null,
          name,
          amountTry: amt,
          previousAmountTry: null,
          lastAmountChangeAt: null,
          billingCycle: 'monthly',
          renewalMonth: new Date().getMonth() + 1,
          renewalDay: safePayday,
          active: true,
          color: (item && item.color) || '#6366f1',
          short,
          paymentStatus: 'upcoming',
          priority: 'flexible',
        };
      })
      .filter((s) => s.amountTry > 0);

    const startAcc = p.startingAccount && typeof p.startingAccount === 'object' ? p.startingAccount : null;
    const addedAccounts = [];
    if (startAcc && Number(startAcc.balanceTry) > 0) {
      const accType = startAcc.type === 'cash' ? 'cash' : 'bank';
      addedAccounts.push({
        id: App.Utils.createId('acc'),
        type: accType,
        name:
          String(startAcc.name || '').trim() ||
          (accType === 'cash' ? tt('storeMsg.defaultCashWallet') : tt('storeMsg.defaultMainBank')),
        balanceTry: Math.max(0, Number(startAcc.balanceTry) || 0),
        assetType: 'TRY',
        assetAmount: 0,
        costBasisTry: 0,
        limitTry: 0,
        statementDay: 1,
        dueDay: 10,
        debtTry: 0,
        billedDebtTry: 0,
        lastCutAt: '',
        createdAt: nowIso,
      });
    }

    state = {
      ...state,
      payday: safePayday,
      incomeMode: nextIncomeMode,
      singleIncomeTry: nextSingleIncomeTry,
      singleIncomeStatus: nextSingleIncomeStatus,
      incomeItems: nextIncomeItems,
      expenses: [...(state.expenses || []), ...addedExpenses],
      debts: [...(state.debts || []), ...addedDebts],
      subscriptions: [...(state.subscriptions || []), ...addedSubs],
      accounts: [...(state.accounts || []), ...addedAccounts],
      focusView: 'overview',
    };
    notify();
    return {
      incomes: cleanIncomes.length,
      fixedExpenses: addedExpenses.length,
      debts: addedDebts.length,
      subscriptions: addedSubs.length,
      accounts: addedAccounts.length,
    };
  }

  function markBackupTimestamp() {
    const nowIso = new Date().toISOString();
    state = {
      ...state,
      lastBackupAt: nowIso,
      dirtySinceBackup: false,
      backupMeta: {
        lastBackupAt: nowIso,
        changesSinceBackup: 0,
        dismissedAt: null,
        dismissedUntil: null,
      },
    };
    notify(true);
  }

  function dismissBackupReminderToday() {
    snoozeBackupReminder(1);
  }

  function snoozeBackupReminder(days) {
    const dCount = Math.max(1, Math.min(30, parseInt(days, 10) || 7));
    const until = new Date();
    until.setDate(until.getDate() + dCount);
    const y = until.getFullYear();
    const m = String(until.getMonth() + 1).padStart(2, '0');
    const day = String(until.getDate()).padStart(2, '0');
    const curMeta = state.backupMeta || {
      lastBackupAt: state.lastBackupAt || null,
      changesSinceBackup: 0,
      dismissedAt: null,
      dismissedUntil: null,
    };
    state = {
      ...state,
      backupMeta: {
        ...curMeta,
        dismissedAt: App.Utils.getTodayIso(),
        dismissedUntil: `${y}-${m}-${day}`,
      },
    };
    notify(true);
  }

  function deleteExpense(id) {
    const list = state.expenses || [];
    const idx = list.findIndex((exp) => exp.id === id);
    if (idx === -1) return null;
    const removed = { ...list[idx] };
    let nextAccounts = state.accounts || [];
    if (removed.status !== 'upcoming' && removed.accountId) {
      nextAccounts = adjustAccountListByDelta(
        nextAccounts,
        removed.accountId,
        'expense',
        removed.amountTry,
        -1,
        state.rates
      );
    }
    const nextCardInstallments = removed.cardInstallmentId
      ? (state.cardInstallments || []).map((ci) =>
          ci.id === removed.cardInstallmentId && ci.currentExpenseId === id
            ? { ...ci, currentExpenseId: '' }
            : ci
        )
      : state.cardInstallments;
    state = {
      ...state,
      expenses: list.filter((exp) => exp.id !== id),
      accounts: nextAccounts,
      cardInstallments: nextCardInstallments,
    };
    notify();
    return { item: removed, index: idx };
  }

  function restoreExpense(item, index) {
    if (!item || !item.id) return;
    const list = (state.expenses || []).filter((e) => e.id !== item.id);
    const pos = Math.min(list.length, Math.max(0, Number(index) || 0));
    list.splice(pos, 0, item);
    let nextAccounts = state.accounts || [];
    if (item.status !== 'upcoming' && item.accountId) {
      nextAccounts = adjustAccountListByDelta(
        nextAccounts,
        item.accountId,
        'expense',
        item.amountTry,
        1,
        state.rates
      );
    }
    const nextCardInstallments = item.cardInstallmentId
      ? (state.cardInstallments || []).map((ci) =>
          ci.id === item.cardInstallmentId && !ci.currentExpenseId
            ? { ...ci, currentExpenseId: item.id }
            : ci
        )
      : state.cardInstallments;
    state = { ...state, expenses: list, accounts: nextAccounts, cardInstallments: nextCardInstallments };
    notify();
  }

  // Hedef Kavanozları Eylemleri
  function addGoal(payload) {
    const targetTry = Math.max(1, Number(payload.targetTry) || 0);
    if (!(targetTry > 0)) return null;
    const validAssets = ['TRY', 'USD', 'EUR', 'GOLD'];
    const assetType = validAssets.includes(payload.assetType) ? payload.assetType : 'TRY';
    const unit = App.Utils.getAssetUnitTry(assetType, state.rates);
    const assetAmount = assetType !== 'TRY' ? Math.max(0, Number(payload.assetAmount) || 0) : 0;
    const savedTry = assetType !== 'TRY' ? assetAmount * unit : Math.max(0, Number(payload.savedTry) || 0);

    const newGoal = {
      id: App.Utils.createId('goal'),
      title: String(payload.title || '').trim() || tt('storeMsg.defaultGoalName'),
      targetTry,
      savedTry,
      assetType,
      assetAmount,
      targetDate: typeof payload.targetDate === 'string' ? payload.targetDate : '',
      icon: typeof payload.icon === 'string' && payload.icon.trim() ? payload.icon.trim() : '🎯',
      createdAt: new Date().toISOString(),
    };
    state = { ...state, goals: [...(state.goals || []), newGoal] };
    notify();
    return newGoal;
  }

  function adjustGoalSaved(id, deltaTry, deltaAssetUnits) {
    state = {
      ...state,
      goals: (state.goals || []).map((g) => {
        if (g.id !== id) return g;
        const at = g.assetType || 'TRY';
        const unit = App.Utils.getAssetUnitTry(at, state.rates);
        if (at !== 'TRY') {
          const dUnits = Number.isFinite(Number(deltaAssetUnits))
            ? Number(deltaAssetUnits)
            : (Number(deltaTry) || 0) / unit;
          const nextUnits = Math.max(0, (Number(g.assetAmount) || 0) + dUnits);
          return { ...g, assetAmount: nextUnits, savedTry: nextUnits * unit };
        }
        const nextSaved = Math.max(0, (Number(g.savedTry) || 0) + (Number(deltaTry) || 0));
        return { ...g, savedTry: nextSaved };
      }),
    };
    notify();
    const positive = Number.isFinite(Number(deltaAssetUnits)) ? Number(deltaAssetUnits) > 0 : (Number(deltaTry) || 0) > 0;
    if (positive && App.ThemeFx && App.ThemeFx.triggerSparkle) App.ThemeFx.triggerSparkle();
  }

  // 12 Aylık Yaşam Olayları Eylemleri
  function addLifeEvent(payload) {
    const validModes = ['once_amount', 'recurring_amount', 'income_pct'];
    const title = String(payload.title || '').trim();
    if (!title) return null;
    const ev = {
      id: App.Utils.createId('ev'),
      title,
      monthKey: /^\d{4}-\d{2}$/.test(payload.monthKey) ? payload.monthKey : App.Utils.getTodayIso().slice(0, 7),
      mode: validModes.includes(payload.mode) ? payload.mode : 'once_amount',
      value: Number(payload.value) || 0,
      createdAt: new Date().toISOString(),
    };
    state = { ...state, lifeEvents: [...(state.lifeEvents || []), ev] };
    notify();
    return ev;
  }

  function updateLifeEvent(id, updates) {
    const validModes = ['once_amount', 'recurring_amount', 'income_pct'];
    state = {
      ...state,
      lifeEvents: (state.lifeEvents || []).map((ev) => {
        if (ev.id !== id) return ev;
        return {
          ...ev,
          title: updates.title != null ? String(updates.title).trim() || ev.title : ev.title,
          monthKey: /^\d{4}-\d{2}$/.test(updates.monthKey) ? updates.monthKey : ev.monthKey,
          mode: validModes.includes(updates.mode) ? updates.mode : ev.mode,
          value: updates.value != null ? Number(updates.value) || 0 : ev.value,
        };
      }),
    };
    notify();
  }

  function deleteLifeEvent(id) {
    const list = state.lifeEvents || [];
    const idx = list.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const removed = { ...list[idx] };
    state = { ...state, lifeEvents: list.filter((e) => e.id !== id) };
    notify();
    return { item: removed, index: idx };
  }

  function restoreLifeEvent(item, index) {
    if (!item || !item.id) return;
    const list = (state.lifeEvents || []).filter((e) => e.id !== item.id);
    const pos = Math.min(list.length, Math.max(0, Number(index) || 0));
    list.splice(pos, 0, item);
    state = { ...state, lifeEvents: list };
    notify();
  }

  function deleteGoal(id) {
    const list = state.goals || [];
    const idx = list.findIndex((g) => g.id === id);
    if (idx === -1) return null;
    const removed = { ...list[idx] };
    state = { ...state, goals: list.filter((g) => g.id !== id) };
    notify();
    return { item: removed, index: idx };
  }

  function restoreGoal(item, index) {
    if (!item || !item.id) return;
    const list = (state.goals || []).filter((g) => g.id !== item.id);
    const pos = Math.min(list.length, Math.max(0, Number(index) || 0));
    list.splice(pos, 0, item);
    state = { ...state, goals: list };
    notify();
  }

  // Aktif Borçlar Eylemleri (Opsiyonel)
  function addDebt(payload) {
    const remainingTry = Math.max(0, Number(payload.remainingTry) || 0);
    if (!(remainingTry > 0)) return null;
    const validTypes = ['credit_card', 'loan', 'personal'];
    const dueRaw = parseInt(payload.dueDay, 10);
    const newDebt = {
      id: App.Utils.createId('debt'),
      title: String(payload.title || '').trim() || tt('storeMsg.defaultDebtName'),
      debtType: validTypes.includes(payload.debtType) ? payload.debtType : 'credit_card',
      remainingTry,
      monthlyPlannedTry: Math.max(0, Number(payload.monthlyPlannedTry) || 0),
      monthlyInterestPct: Math.min(100, Math.max(0, Number(payload.monthlyInterestPct) || 0)),
      dueDay: Number.isFinite(dueRaw) && dueRaw >= 1 && dueRaw <= 31 ? dueRaw : null,
      createdAt: new Date().toISOString(),
    };
    state = { ...state, debts: [...(state.debts || []), newDebt] };
    notify();
    return newDebt;
  }

  function updateDebt(id, updates) {
    const validTypes = ['credit_card', 'loan', 'personal'];
    state = {
      ...state,
      debts: (state.debts || []).map((d) => {
        if (d.id !== id) return d;
        const dueRaw = updates.dueDay != null && updates.dueDay !== '' ? parseInt(updates.dueDay, 10) : null;
        return {
          ...d,
          title: updates.title != null ? String(updates.title).trim() || d.title : d.title,
          debtType: validTypes.includes(updates.debtType) ? updates.debtType : d.debtType,
          remainingTry: updates.remainingTry != null ? Math.max(0, Number(updates.remainingTry) || 0) : d.remainingTry,
          monthlyPlannedTry:
            updates.monthlyPlannedTry != null ? Math.max(0, Number(updates.monthlyPlannedTry) || 0) : d.monthlyPlannedTry,
          monthlyInterestPct:
            updates.monthlyInterestPct != null
              ? Math.min(100, Math.max(0, Number(updates.monthlyInterestPct) || 0))
              : Number(d.monthlyInterestPct) || 0,
          dueDay: Number.isFinite(dueRaw) && dueRaw >= 1 && dueRaw <= 31 ? dueRaw : null,
        };
      }),
    };
    notify();
  }

  function payDebt(id, amountTry) {
    const amt = Math.max(0, Number(amountTry) || 0);
    if (!(amt > 0)) return;
    state = {
      ...state,
      debts: (state.debts || []).map((d) => {
        if (d.id !== id) return d;
        const nextRem = Math.max(0, (Number(d.remainingTry) || 0) - amt);
        return { ...d, remainingTry: nextRem };
      }),
    };
    notify();
    if (App.ThemeFx && App.ThemeFx.triggerSparkle) App.ThemeFx.triggerSparkle();
  }

  function deleteDebt(id) {
    const list = state.debts || [];
    const idx = list.findIndex((d) => d.id === id);
    if (idx === -1) return null;
    const removed = { ...list[idx] };
    state = { ...state, debts: list.filter((d) => d.id !== id) };
    notify();
    return { item: removed, index: idx };
  }

  function restoreDebt(item, index) {
    if (!item || !item.id) return;
    const list = (state.debts || []).filter((d) => d.id !== item.id);
    const pos = Math.min(list.length, Math.max(0, Number(index) || 0));
    list.splice(pos, 0, item);
    state = { ...state, debts: list };
    notify();
  }

  // Banka Ekstresi Toplu İçe Aktarım & Tek Tıkla Geri Al
  function importStatementEntries(entries, options) {
    if (!Array.isArray(entries) || entries.length === 0) {
      return { expenseIds: [], incomeIds: [], prevIncomeMode: state.incomeMode };
    }
    const opts = options && typeof options === 'object' ? options : {};
    const sharedAccountId = typeof opts.accountId === 'string' ? opts.accountId : '';
    const today = App.Utils.getTodayIso();
    const defaultCatId = (state.categories.find((c) => c.id === 'cat_diger') || state.categories[0]).id;
    const newExpenses = [];
    const newIncomes = [];
    let nextAccounts = state.accounts || [];

    entries.forEach((entry) => {
      const amt = Number(entry.amountTry) || 0;
      if (!(amt > 0)) return;
      const dateIso = entry.date || today;
      const title =
        String(entry.title || '').trim() ||
        (entry.kind === 'income' ? tt('storeMsg.stmtIncome') : tt('storeMsg.stmtExpense'));
      const accId = typeof entry.accountId === 'string' && entry.accountId ? entry.accountId : sharedAccountId;

      if (entry.kind === 'income') {
        const dParts = String(dateIso).split('-');
        const dayNum = dParts.length === 3 ? Math.min(31, Math.max(1, parseInt(dParts[2], 10) || 1)) : new Date().getDate();
        newIncomes.push({
          id: App.Utils.createId('inc'),
          title,
          amountType: 'fixed',
          amountTry: amt,
          minAmountTry: 0,
          maxAmountTry: 0,
          frequency: 'once',
          dayOfMonth: dayNum,
          anchorDate: dateIso,
          weekendRule: 'none',
          status: 'received',
          isPrimary: false,
          accountId: accId,
        });
        if (accId) {
          nextAccounts = adjustAccountListByDelta(nextAccounts, accId, 'income', amt, 1, state.rates);
        }
      } else {
        const catId =
          entry.categoryId && state.categories.some((c) => c.id === entry.categoryId)
            ? entry.categoryId
            : defaultCatId;
        newExpenses.push({
          id: App.Utils.createId('exp'),
          title,
          amountTry: amt,
          categoryId: catId,
          date: dateIso,
          note: tt('storeMsg.stmtNote'),
          tagId: entry.tagId || '',
          status: 'paid',
          priority: 'flexible',
          accountId: accId,
        });
        if (accId) {
          nextAccounts = adjustAccountListByDelta(nextAccounts, accId, 'expense', amt, 1, state.rates);
        }
      }
    });

    if (newExpenses.length === 0 && newIncomes.length === 0) {
      return { expenseIds: [], incomeIds: [], prevIncomeMode: state.incomeMode };
    }

    const prevIncomeMode = state.incomeMode;
    let nextIncomeItems = state.incomeItems || [];
    let nextIncomeMode = state.incomeMode;
    let synthesizedPrimaryId = null;

    if (newIncomes.length > 0) {
      // Tek gelir modundaysa ve mevcut tek gelir varsa onu da kaybetmeden items moduna geçir
      if (state.incomeMode === 'single' && nextIncomeItems.length === 0 && (Number(state.singleIncomeTry) || 0) > 0) {
        synthesizedPrimaryId = App.Utils.createId('inc');
        nextIncomeItems = [
          {
            id: synthesizedPrimaryId,
            title: tt('storeMsg.primarySalary'),
            amountType: 'fixed',
            amountTry: Number(state.singleIncomeTry) || 0,
            minAmountTry: 0,
            maxAmountTry: 0,
            frequency: 'monthly',
            dayOfMonth: state.payday || 15,
            anchorDate: today,
            weekendRule: state.singleWeekendRule || 'none',
            status: state.singleIncomeStatus || 'received',
            isPrimary: true,
            accountId: '',
          },
        ];
      }
      nextIncomeItems = [...nextIncomeItems, ...newIncomes];
      if (!nextIncomeItems.some((i) => i.isPrimary) && nextIncomeItems.length > 0) {
        nextIncomeItems[0] = { ...nextIncomeItems[0], isPrimary: true };
      }
      nextIncomeMode = 'items';
    }

    state = {
      ...state,
      incomeMode: nextIncomeMode,
      incomeItems: nextIncomeItems,
      expenses: [...newExpenses, ...(state.expenses || [])],
      accounts: nextAccounts,
    };
    notify();

    return {
      expenseIds: newExpenses.map((e) => e.id),
      incomeIds: newIncomes.map((i) => i.id),
      prevIncomeMode,
      synthesizedPrimaryId,
    };
  }

  function undoStatementImport(expenseIds, incomeIds, prevIncomeMode, synthesizedPrimaryId) {
    const expSet = new Set(expenseIds || []);
    const incSet = new Set(incomeIds || []);
    if (expSet.size === 0 && incSet.size === 0) return;

    let nextAccounts = state.accounts || [];
    (state.expenses || []).forEach((e) => {
      if (expSet.has(e.id) && e.status !== 'upcoming' && e.accountId) {
        nextAccounts = adjustAccountListByDelta(nextAccounts, e.accountId, 'expense', e.amountTry, -1, state.rates);
      }
    });
    (state.incomeItems || []).forEach((i) => {
      if (incSet.has(i.id) && i.status === 'received' && i.accountId) {
        const effAmt = App.Cashflow ? App.Cashflow.getEffectiveItemAmountTry(i) : i.amountTry;
        nextAccounts = adjustAccountListByDelta(nextAccounts, i.accountId, 'income', effAmt, -1, state.rates);
      }
    });

    let nextIncomes = (state.incomeItems || []).filter((i) => !incSet.has(i.id));
    let nextIncomeMode = state.incomeMode;

    // İçe aktarım sırasında single -> items geçişi olduysa ve kullanıcı başka gelir eklemediyse single'a dön
    if (prevIncomeMode === 'single') {
      const remainingNonSynth = synthesizedPrimaryId
        ? nextIncomes.filter((i) => i.id !== synthesizedPrimaryId)
        : nextIncomes;
      if (remainingNonSynth.length === 0) {
        nextIncomes = [];
        nextIncomeMode = 'single';
      }
    }

    if (nextIncomes.length > 0 && !nextIncomes.some((i) => i.isPrimary)) {
      nextIncomes = nextIncomes.map((it, idx) => ({ ...it, isPrimary: idx === 0 }));
    }

    state = {
      ...state,
      incomeMode: nextIncomeMode,
      expenses: (state.expenses || []).filter((e) => !expSet.has(e.id)),
      incomeItems: nextIncomes,
      accounts: nextAccounts,
    };
    notify();
  }

  // Faz 10: 4 Türlü Hesap & Kart Eylemleri (bank | cash | investment | credit_card)
  function addAccount(payload) {
    const validTypes = ['bank', 'cash', 'investment', 'credit_card'];
    const validAssets = ['TRY', 'USD', 'EUR', 'GOLD'];
    const type = validTypes.includes(payload.type) ? payload.type : 'bank';
    const name = String(payload.name || '').trim() || tt('storeMsg.defaultAccountName');
    const assetType = type === 'investment' && validAssets.includes(payload.assetType) ? payload.assetType : 'TRY';
    let balanceTry = Number(payload.balanceTry);
    if (!Number.isFinite(balanceTry)) balanceTry = 0;
    let assetAmount = 0;
    if (type === 'investment' && assetType !== 'TRY') {
      assetAmount = Math.max(0, Number(payload.assetAmount) || 0);
      balanceTry = assetAmount * App.Utils.getAssetUnitTry(assetType, state.rates);
    } else if (type === 'investment') {
      balanceTry = Math.max(0, balanceTry);
    } else if (type === 'credit_card') {
      balanceTry = 0;
    }

    const ccDebtVal = type === 'credit_card' ? Math.max(0, Number(payload.debtTry) || 0) : 0;
    const ccBilledVal =
      type === 'credit_card'
        ? Math.min(ccDebtVal, Math.max(0, Number(payload.billedDebtTry) || 0))
        : 0;
    const item = {
      id: App.Utils.createId('acc'),
      type,
      name,
      balanceTry,
      assetType,
      assetAmount,
      costBasisTry:
        type === 'investment' && assetType !== 'TRY' ? Math.max(0, Number(payload.costBasisTry) || 0) : 0,
      limitTry: type === 'credit_card' ? Math.max(0, Number(payload.limitTry) || 0) : 0,
      statementDay: type === 'credit_card' ? Math.min(31, Math.max(1, parseInt(payload.statementDay, 10) || 1)) : 1,
      dueDay: type === 'credit_card' ? Math.min(31, Math.max(1, parseInt(payload.dueDay, 10) || 11)) : 11,
      debtTry: ccDebtVal,
      billedDebtTry: ccBilledVal,
      createdAt: new Date().toISOString(),
    };
    state = { ...state, accounts: [...(state.accounts || []), item] };
    notify();
    return item;
  }

  function updateAccount(id, payload) {
    const validTypes = ['bank', 'cash', 'investment', 'credit_card'];
    const validAssets = ['TRY', 'USD', 'EUR', 'GOLD'];
    state = {
      ...state,
      accounts: (state.accounts || []).map((acc) => {
        if (acc.id !== id) return acc;
        const type = validTypes.includes(payload.type) ? payload.type : acc.type;
        const assetType =
          type === 'investment' && validAssets.includes(payload.assetType)
            ? payload.assetType
            : type === 'investment'
            ? acc.assetType || 'TRY'
            : 'TRY';
        let balanceTry = payload.balanceTry != null ? Number(payload.balanceTry) : Number(acc.balanceTry) || 0;
        if (!Number.isFinite(balanceTry)) balanceTry = 0;
        let assetAmount =
          payload.assetAmount != null ? Math.max(0, Number(payload.assetAmount) || 0) : Number(acc.assetAmount) || 0;
        if (type === 'investment' && assetType !== 'TRY') {
          balanceTry = assetAmount * App.Utils.getAssetUnitTry(assetType, state.rates);
        } else if (type === 'investment') {
          assetAmount = 0;
          balanceTry = Math.max(0, balanceTry);
        } else if (type === 'credit_card') {
          balanceTry = 0;
          assetAmount = 0;
        } else {
          assetAmount = 0;
        }
        const nextDebtTry =
          type === 'credit_card'
            ? Math.max(0, payload.debtTry != null ? Number(payload.debtTry) || 0 : Number(acc.debtTry) || 0)
            : 0;
        const nextBilledTry =
          type === 'credit_card'
            ? Math.min(
                nextDebtTry,
                Math.max(
                  0,
                  payload.billedDebtTry != null
                    ? Number(payload.billedDebtTry) || 0
                    : Number(acc.billedDebtTry) || 0
                )
              )
            : 0;
        return {
          ...acc,
          type,
          name: (payload.name != null ? String(payload.name) : acc.name).trim() || acc.name,
          balanceTry,
          assetType,
          assetAmount,
          costBasisTry:
            type === 'investment' && assetType !== 'TRY'
              ? Math.max(
                  0,
                  payload.costBasisTry != null
                    ? Number(payload.costBasisTry) || 0
                    : Number(acc.costBasisTry) || 0
                )
              : 0,
          limitTry:
            type === 'credit_card'
              ? Math.max(0, payload.limitTry != null ? Number(payload.limitTry) || 0 : Number(acc.limitTry) || 0)
              : 0,
          statementDay:
            type === 'credit_card'
              ? Math.min(31, Math.max(1, parseInt(payload.statementDay, 10) || acc.statementDay || 1))
              : 1,
          dueDay:
            type === 'credit_card'
              ? Math.min(31, Math.max(1, parseInt(payload.dueDay, 10) || acc.dueDay || 11))
              : 11,
          debtTry: nextDebtTry,
          billedDebtTry: nextBilledTry,
        };
      }),
    };
    notify();
  }

  function deleteAccount(id) {
    const list = state.accounts || [];
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const removed = { ...list[idx] };
    const affectedExpenseIds = [];
    const nextExpenses =
      removed.type === 'credit_card'
        ? (state.expenses || []).map((e) => {
            if (e.accountId !== id) return e;
            affectedExpenseIds.push(e.id);
            return { ...e, wasCreditCard: true };
          })
        : state.expenses;
    const removedCardInstallments =
      removed.type === 'credit_card'
        ? (state.cardInstallments || []).filter((ci) => ci.accountId === id)
        : [];
    const nextCardInstallments =
      removed.type === 'credit_card'
        ? (state.cardInstallments || []).filter((ci) => ci.accountId !== id)
        : state.cardInstallments;
    state = {
      ...state,
      accounts: list.filter((a) => a.id !== id),
      expenses: nextExpenses,
      cardInstallments: nextCardInstallments,
    };
    notify();
    return { item: removed, index: idx, affectedExpenseIds, removedCardInstallments };
  }

  function restoreAccount(item, index, affectedExpenseIds, removedCardInstallments) {
    if (!item || !item.id) return;
    const list = (state.accounts || []).filter((a) => a.id !== item.id);
    const pos = Math.min(list.length, Math.max(0, Number(index) || 0));
    list.splice(pos, 0, item);
    const expSet = new Set(Array.isArray(affectedExpenseIds) ? affectedExpenseIds : []);
    const nextExpenses =
      expSet.size > 0
        ? (state.expenses || []).map((e) =>
            expSet.has(e.id) ? { ...e, accountId: item.id, wasCreditCard: false } : e
          )
        : state.expenses;
    const restoredCci = Array.isArray(removedCardInstallments) ? removedCardInstallments : [];
    const existingCciIds = new Set((state.cardInstallments || []).map((ci) => ci.id));
    const nextCardInstallments =
      restoredCci.length > 0
        ? [...restoredCci.filter((ci) => !existingCciIds.has(ci.id)), ...(state.cardInstallments || [])]
        : state.cardInstallments;
    state = {
      ...state,
      accounts: list,
      expenses: nextExpenses,
      cardInstallments: nextCardInstallments,
    };
    notify();
  }

  function transferBetweenAccounts(fromId, toId, amountTry) {
    const amt = Math.max(0, Number(amountTry) || 0);
    if (!fromId || !toId || fromId === toId || !(amt > 0)) {
      return { ok: false, error: tt('storeMsg.transferInvalid') };
    }
    const list = state.accounts || [];
    const fromAcc = list.find((a) => a.id === fromId);
    const toAcc = list.find((a) => a.id === toId);
    if (!fromAcc || !toAcc) {
      return { ok: false, error: tt('storeMsg.transferNotFound') };
    }
    if (fromAcc.type === 'credit_card') {
      return { ok: false, error: tt('storeMsg.transferFromCardErr') };
    }

    const fromBefore = { ...fromAcc };
    const toBefore = { ...toAcc };
    const prevCardPaymentsPeriodTry = Number(state.cardPaymentsPeriodTry) || 0;
    const isCardPay = toAcc.type === 'credit_card';

    let nextAccounts = adjustAccountListByDelta(list, fromId, 'expense', amt, 1, state.rates);
    nextAccounts = adjustAccountListByDelta(nextAccounts, toId, 'income', amt, 1, state.rates);

    state = {
      ...state,
      accounts: nextAccounts,
      cardPaymentsPeriodTry: isCardPay ? prevCardPaymentsPeriodTry + amt : prevCardPaymentsPeriodTry,
    };
    notify();
    if (App.ThemeFx) App.ThemeFx.triggerSparkle();
    return {
      ok: true,
      isCardPayment: isCardPay,
      fromName: fromAcc.name,
      toName: toAcc.name,
      undo: { fromBefore, toBefore, prevCardPaymentsPeriodTry },
    };
  }

  function undoTransfer(undo) {
    if (!undo || !undo.fromBefore || !undo.toBefore) return;
    state = {
      ...state,
      accounts: (state.accounts || []).map((a) => {
        if (a.id === undo.fromBefore.id) return { ...a, ...undo.fromBefore };
        if (a.id === undo.toBefore.id) return { ...a, ...undo.toBefore };
        return a;
      }),
      cardPaymentsPeriodTry:
        typeof undo.prevCardPaymentsPeriodTry === 'number'
          ? undo.prevCardPaymentsPeriodTry
          : state.cardPaymentsPeriodTry || 0,
    };
    notify();
  }

  // Kredi kartı hesap kesimi: mevcut toplam dönem borcunu kesilmiş ekstre borcuna aktarır
  function cutCreditCardStatement(cardId) {
    const list = state.accounts || [];
    const target = list.find((a) => a.id === cardId && a.type === 'credit_card');
    if (!target || !(Number(target.debtTry) > 0)) return null;
    const prevBilled = Number(target.billedDebtTry) || 0;
    const nextBilled = Number(target.debtTry) || 0;
    if (Math.abs(nextBilled - prevBilled) < 0.01) return null;
    state = {
      ...state,
      accounts: list.map((a) => (a.id === cardId ? { ...a, billedDebtTry: nextBilled } : a)),
    };
    notify();
    if (App.ThemeFx) App.ThemeFx.triggerSparkle();
    return {
      cardName: target.name,
      billedDebtTry: nextBilled,
      undo: { cardId, prevBilled },
    };
  }

  function undoCutCreditCardStatement(undo) {
    if (!undo || !undo.cardId) return;
    state = {
      ...state,
      accounts: (state.accounts || []).map((a) =>
        a.id === undo.cardId
          ? { ...a, billedDebtTry: Math.min(Number(a.debtTry) || 0, Math.max(0, Number(undo.prevBilled) || 0)) }
          : a
      ),
    };
    notify();
  }

  // Gerçek Kredi Kartı Taksitli Alışveriş Motoru:
  // Bu dönem giderine ve kart dönem borcuna yalnızca 1. taksit eklenir;
  // kalan taksitler cardInstallments[] üzerinde bloke olarak tutulur (çift sayım yok).
  function addCreditCardInstallmentPurchase(payload) {
    const count = Math.min(36, Math.max(2, parseInt(payload.installmentCount, 10) || 2));
    const totalTry = Math.max(0, Number(payload.amountTry) || 0);
    const accId = typeof payload.accountId === 'string' ? payload.accountId : '';
    const card = accId ? (state.accounts || []).find((a) => a.id === accId && a.type === 'credit_card') : null;
    if (!card || !(totalTry > 0)) return null;

    const monthlyTry = Math.round((totalTry / count) * 100) / 100;
    const prevCard = { ...card };
    const cleanTitle = (payload.title || '').trim() || tt('storeMsg.defaultCardInstTitle');
    const dateIso = payload.date || App.Utils.getTodayIso();
    const status = payload.status === 'upcoming' ? 'upcoming' : 'paid';
    const needIds = App.Defaults.NEED_CATEGORY_IDS || [];
    const catId = payload.categoryId || (state.categories[0] && state.categories[0].id) || 'cat_diger';
    const priority =
      payload.priority === 'critical' || payload.priority === 'flexible'
        ? payload.priority
        : needIds.includes(catId)
        ? 'critical'
        : 'flexible';

    const planId = App.Utils.createId('cci');
    const expId = App.Utils.createId('exp');

    const newExpense = {
      id: expId,
      title: cleanTitle,
      amountTry: monthlyTry,
      categoryId: catId,
      date: dateIso,
      note: (payload.note || '').trim(),
      tagId: payload.tagId || '',
      status,
      priority,
      accountId: card.id,
      wasCreditCard: true,
      isRecurring: false,
      cardInstallmentId: planId,
      installmentNumber: 1,
      installmentCount: count,
    };

    const plan = {
      id: planId,
      accountId: card.id,
      title: cleanTitle,
      categoryId: catId,
      tagId: payload.tagId || '',
      note: (payload.note || '').trim(),
      priority,
      totalAmountTry: totalTry,
      installmentCount: count,
      currentInstallment: 1,
      remainingInstallments: count - 1,
      monthlyAmountTry: monthlyTry,
      startPeriod: String(dateIso).slice(0, 7),
      currentExpenseId: expId,
      createdAt: new Date().toISOString(),
    };

    const nextAccounts =
      status === 'paid'
        ? adjustAccountListByDelta(state.accounts || [], card.id, 'expense', monthlyTry, 1, state.rates)
        : state.accounts || [];

    state = {
      ...state,
      expenses: [newExpense, ...(state.expenses || [])],
      cardInstallments: [plan, ...(state.cardInstallments || [])],
      accounts: nextAccounts,
    };
    notify();
    if (App.ThemeFx) App.ThemeFx.triggerSparkle();
    return {
      plan,
      expense: newExpense,
      monthlyTry,
      totalTry,
      count,
      undo: { planId: plan.id, expenseId: expId, prevCard },
    };
  }

  function undoCreditCardInstallmentPurchase(undo) {
    if (!undo || !undo.planId) return;
    state = {
      ...state,
      cardInstallments: (state.cardInstallments || []).filter((i) => i.id !== undo.planId),
      expenses: undo.expenseId
        ? (state.expenses || []).filter((e) => e.id !== undo.expenseId)
        : state.expenses,
      accounts: undo.prevCard
        ? (state.accounts || []).map((a) => (a.id === undo.prevCard.id ? { ...a, ...undo.prevCard } : a))
        : state.accounts,
    };
    notify();
  }

  function deleteCardInstallment(planId) {
    const list = state.cardInstallments || [];
    const idx = list.findIndex((i) => i.id === planId);
    if (idx === -1) return null;
    const removedPlan = { ...list[idx] };
    const expList = state.expenses || [];
    const expIdx = removedPlan.currentExpenseId
      ? expList.findIndex((e) => e.id === removedPlan.currentExpenseId)
      : -1;
    const removedExpense = expIdx !== -1 ? { ...expList[expIdx] } : null;
    let nextAccounts = state.accounts || [];
    if (removedExpense && removedExpense.status !== 'upcoming' && removedExpense.accountId) {
      nextAccounts = adjustAccountListByDelta(
        nextAccounts,
        removedExpense.accountId,
        'expense',
        removedExpense.amountTry,
        -1,
        state.rates
      );
    }
    state = {
      ...state,
      cardInstallments: list.filter((i) => i.id !== planId),
      expenses: removedExpense ? expList.filter((e) => e.id !== removedExpense.id) : expList,
      accounts: nextAccounts,
    };
    notify();
    return { plan: removedPlan, planIndex: idx, expense: removedExpense, expenseIndex: expIdx };
  }

  function restoreCardInstallment(undo) {
    if (!undo || !undo.plan || !undo.plan.id) return;
    const ciList = (state.cardInstallments || []).filter((i) => i.id !== undo.plan.id);
    const ciPos = Math.min(ciList.length, Math.max(0, Number(undo.planIndex) || 0));
    ciList.splice(ciPos, 0, undo.plan);

    let expList = state.expenses || [];
    let nextAccounts = state.accounts || [];
    if (undo.expense && undo.expense.id) {
      expList = expList.filter((e) => e.id !== undo.expense.id);
      const ePos = Math.min(expList.length, Math.max(0, Number(undo.expenseIndex) || 0));
      expList.splice(ePos, 0, undo.expense);
      if (undo.expense.status !== 'upcoming' && undo.expense.accountId) {
        nextAccounts = adjustAccountListByDelta(
          nextAccounts,
          undo.expense.accountId,
          'expense',
          undo.expense.amountTry,
          1,
          state.rates
        );
      }
    }
    state = { ...state, cardInstallments: ciList, expenses: expList, accounts: nextAccounts };
    notify();
  }

  // Faz 10: Alacaklarım (receivables) Eylemleri
  function addReceivable(payload) {
    const amt = Math.max(0, Number(payload.amountTry) || 0);
    if (!(amt > 0)) return null;
    const item = {
      id: App.Utils.createId('rcv'),
      title: String(payload.title || '').trim() || tt('storeMsg.defaultReceivableName'),
      amountTry: amt,
      expectedDate: typeof payload.expectedDate === 'string' ? payload.expectedDate : '',
      status: 'open',
      collectedAt: '',
      collectedAccountId: '',
      createdAt: new Date().toISOString(),
    };
    state = { ...state, receivables: [item, ...(state.receivables || [])] };
    notify();
    return item;
  }

  function updateReceivable(id, payload) {
    state = {
      ...state,
      receivables: (state.receivables || []).map((r) => {
        if (r.id !== id) return r;
        const amt = payload.amountTry != null ? Math.max(0.01, Number(payload.amountTry) || r.amountTry) : r.amountTry;
        return {
          ...r,
          title: (payload.title != null ? String(payload.title) : r.title).trim() || r.title,
          amountTry: amt,
          expectedDate: payload.expectedDate != null ? String(payload.expectedDate) : r.expectedDate || '',
        };
      }),
    };
    notify();
  }

  function deleteReceivable(id) {
    const list = state.receivables || [];
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const removed = { ...list[idx] };
    state = { ...state, receivables: list.filter((r) => r.id !== id) };
    notify();
    return { item: removed, index: idx };
  }

  function restoreReceivable(item, index) {
    if (!item || !item.id) return;
    const list = (state.receivables || []).filter((r) => r.id !== item.id);
    const pos = Math.min(list.length, Math.max(0, Number(index) || 0));
    list.splice(pos, 0, item);
    state = { ...state, receivables: list };
    notify();
  }

  function collectReceivable(id, targetAccountId) {
    const list = state.receivables || [];
    const target = list.find((r) => r.id === id);
    if (!target || target.status === 'collected') return null;

    const prevItem = { ...target };
    const accId = typeof targetAccountId === 'string' ? targetAccountId : '';
    const prevAccountObj = accId ? (state.accounts || []).find((a) => a.id === accId) : null;
    const prevAccount = prevAccountObj ? { ...prevAccountObj } : null;

    let nextAccounts = state.accounts || [];
    if (prevAccount) {
      nextAccounts = adjustAccountListByDelta(nextAccounts, accId, 'income', target.amountTry, 1, state.rates);
    }

    const nextReceivables = list.map((r) =>
      r.id === id
        ? {
            ...r,
            status: 'collected',
            collectedAt: App.Utils.getTodayIso(),
            collectedAccountId: prevAccount ? accId : '',
          }
        : r
    );

    state = { ...state, receivables: nextReceivables, accounts: nextAccounts };
    notify();
    if (App.ThemeFx) App.ThemeFx.triggerSparkle();
    return { prevItem, prevAccount };
  }

  function uncollectReceivable(undoInfo) {
    if (!undoInfo || !undoInfo.prevItem) return;
    const nextReceivables = (state.receivables || []).map((r) =>
      r.id === undoInfo.prevItem.id ? { ...undoInfo.prevItem } : r
    );
    let nextAccounts = state.accounts || [];
    if (undoInfo.prevAccount) {
      nextAccounts = nextAccounts.map((a) =>
        a.id === undoInfo.prevAccount.id ? { ...a, ...undoInfo.prevAccount } : a
      );
    }
    state = { ...state, receivables: nextReceivables, accounts: nextAccounts };
    notify();
  }

  App.Store = {
    getState,
    subscribe,
    getIncomeStatusTotals,
    getTotalIncomeTry,
    getReceivedIncomeTry,
    getExpectedIncomeTry,
    getNormalExpensesTry,
    getSubscriptionCycleTotalTry,
    getSubscriptionMyCycleTry,
    getSubscriptionMonthlyTry,
    getActiveSubscriptionsTry,
    getActiveInstallmentsTry,
    getTotalExpensesTry,
    getPaymentBreakdown,
    getCategoryById,
    getTagById,
    addCustomTag,
    applyLifeProfile,
    getBudgetBreakdown,
    getBudgetHealth,
    setThemeId,
    toggleTheme,
    setFxIntensity,
    toggleReduceMotion,
    setGlassDepth,
    setBudgetPulseLight,
    setVizMode,
    setBudgetModel,
    setSavingsTargetPct,
    cycleCurrency,
    setRates,
    setRatesAutoUpdate,
    setPayday,
    setIncomeMode,
    setSingleIncomeTry,
    setSingleIncomeOptions,
    addIncomeItem,
    updateIncomeItem,
    toggleIncomeStatus,
    setPrimaryIncome,
    deleteIncomeItem,
    restoreIncomeItem,
    addCategory,
    updateCategory,
    deleteCategory,
    setCategoryLimit,
    setCategoryLimitsMap,
    addExpense,
    updateExpense,
    deleteExpense,
    restoreExpense,
    toggleExpenseStatus,
    addSubscription,
    updateSubscription,
    markSubscriptionPaidToExpense,
    toggleSubscriptionActive,
    toggleSubscriptionPaymentStatus,
    deleteSubscription,
    restoreSubscription,
    addGoal,
    adjustGoalSaved,
    deleteGoal,
    restoreGoal,
    addDebt,
    updateDebt,
    payDebt,
    deleteDebt,
    restoreDebt,
    importStatementEntries,
    undoStatementImport,
    getAccountById,
    getAccountLiveValueTry,
    getCardInstallmentFutureBlockedTry,
    addAccount,
    updateAccount,
    deleteAccount,
    restoreAccount,
    transferBetweenAccounts,
    undoTransfer,
    cutCreditCardStatement,
    undoCutCreditCardStatement,
    addCreditCardInstallmentPurchase,
    undoCreditCardInstallmentPurchase,
    deleteCardInstallment,
    restoreCardInstallment,
    addReceivable,
    updateReceivable,
    deleteReceivable,
    restoreReceivable,
    collectReceivable,
    uncollectReceivable,
    toggleNetWorthIncludeJars,
    toggleModule,
    setFocusView,
    updateAiConfig,
    clearAiKey,
    setLeakThresholdTry,
    setWorkHoursConfig,
    addInstallment,
    toggleInstallmentActive,
    toggleInstallmentPaymentStatus,
    payOneInstallment,
    deleteInstallment,
    toggleItemPriority,
    postponeIncome,
    depositToBuffer,
    withdrawFromBuffer,
    setBufferAsset,
    getBufferLiveValueTry,
    getGoalLiveSavedTry,
    addLifeEvent,
    updateLifeEvent,
    deleteLifeEvent,
    restoreLifeEvent,
    closeCurrentPeriod,
    markBackupTimestamp,
    dismissBackupReminderToday,
    snoozeBackupReminder,
    replaceStateDirect,
    applyQuickOnboarding,
    applyOnboardingWizard,
    importFullState,
    resetAllData,
  };

  // Çoklu sekme localStorage senkronizasyonu (başka sekmedeki kayıtların ezilmesini önler)
  if (typeof global.addEventListener === 'function') {
    global.addEventListener('storage', (e) => {
      if (!e || (e.key !== STORAGE_KEY && e.key !== 'maas_akisi_privacy_v1')) return;
      if (e.key === 'maas_akisi_privacy_v1') {
        listeners.forEach((fn) => fn(state));
        return;
      }
      const inDemo = Boolean(App.Features && App.Features.DemoMode && App.Features.DemoMode.isDemoMode());
      if (inDemo || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        state = App.Migrations ? App.Migrations.migrateState(parsed, false) : parsed;
        listeners.forEach((fn) => fn(state));
      } catch (err) {
        // Geçersiz veri gelirse mevcut durumu koru
      }
    });
  }
})(window);
