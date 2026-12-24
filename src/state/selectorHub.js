/* ==========================================================================
   MaaşAkışı - 2. İskelet: Tek Merkezli Yerel Omurga (Selector Hub) & Hafıza
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getLoc = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');
  let cachedStateRef = null;
  let cachedLang = null;
  let cachedSnapshot = null;

  // Önceki kapatılan dönemlerden yeni dönem için hafif hatırlatıcı notlar üretir
  function buildPeriodMemoryHints(state) {
    const history = Array.isArray(state.periodHistory) ? state.periodHistory : [];
    if (history.length === 0) return [];

    const last = history[0];
    const { formatMoney } = App.Utils;
    const hints = [];

    if ((Number(last.netChangeTry) || 0) < 0) {
      hints.push({
        level: 'warning',
        text: tt('hub.memDeficit', {
          label: last.label,
          amount: formatMoney(Math.abs(last.netChangeTry), state),
        }),
      });
    } else if ((Number(last.netChangeTry) || 0) > 0) {
      hints.push({
        level: 'good',
        text: tt('hub.memSurplus', {
          label: last.label,
          amount: formatMoney(last.netChangeTry, state),
        }),
      });
    }

    if ((Number(last.discretionaryPct) || 0) >= 30) {
      hints.push({
        level: 'warning',
        text: tt('hub.memDiscretionary', { pct: last.discretionaryPct }),
      });
    }

    if (last.topCategoryName && (Number(last.topCategoryPct) || 0) >= 35) {
      hints.push({
        level: 'info',
        text: tt('hub.memTopCategory', {
          pct: last.topCategoryPct,
          category: last.topCategoryName,
        }),
      });
    }

    if ((Number(last.upcomingTry) || 0) > 0 && hints.length < 3) {
      hints.push({
        level: 'info',
        text: tt('hub.memUpcomingLeft', { amount: formatMoney(last.upcomingTry, state) }),
      });
    }

    return hints.slice(0, 3);
  }

  // Kayıt girilmeyen günler için "Tahmini Akış" hesabı (fiili rakamlarla asla karışmaz)
  function buildEstimatedFlow(state, payments, health, projection) {
    const todayIso = App.Utils.getTodayIso();
    const todayParts = todayIso.split('-');
    const todayDate = new Date(Number(todayParts[0]), Number(todayParts[1]) - 1, Number(todayParts[2]));

    let latestDateIso = null;
    state.expenses.forEach((e) => {
      if (e.date && (!latestDateIso || e.date > latestDateIso)) {
        latestDateIso = e.date;
      }
    });

    let daysSinceLastEntry = null;
    if (latestDateIso) {
      const p = latestDateIso.split('-');
      const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
      daysSinceLastEntry = Math.max(0, Math.round((todayDate.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
    }

    const hasNoEntryToday = daysSinceLastEntry === null || daysSinceLastEntry >= 1;
    const daysLeft = Math.max(0, health.cycle.daysLeft || 0);

    // Tempo kaynağı: mevcut projeksiyon günlük hızı, yoksa son kapatılan dönemin günlük ortalaması
    let estDailyTempoTry = 0;
    let sourceLabel = tt('overview.estSrcFixed');

    if (projection && projection.dailyBurnTry > 0) {
      estDailyTempoTry = projection.dailyBurnTry;
      sourceLabel = tt('overview.estSrcCurrent');
    } else if (Array.isArray(state.periodHistory) && state.periodHistory.length > 0) {
      const lastPaid = Number(state.periodHistory[0].paidTry) || 0;
      if (lastPaid > 0) {
        estDailyTempoTry = lastPaid / 30;
        sourceLabel = tt('overview.estSrcPrev');
      }
    }

    // Fiili serbest bakiyeden kalan günlerin tahmini harcama temposunu düş (sadece tahmini gösterim için)
    const estimatedPeriodEndTry = payments.freeCashAfterUpcomingTry - estDailyTempoTry * daysLeft;

    let noteText = '';
    if (daysSinceLastEntry === null) {
      noteText = tt('overview.estNoteNone');
    } else if (daysSinceLastEntry === 1) {
      noteText = tt('overview.estNoteOne');
    } else if (daysSinceLastEntry >= 2) {
      noteText = tt('overview.estNoteMany', { days: daysSinceLastEntry });
    }

    return {
      daysSinceLastEntry,
      hasNoEntryToday,
      estimatedPeriodEndTry,
      estDailyTempoTry,
      sourceLabel,
      noteText,
    };
  }

  function normalizeTitleKey(str) {
    return String(str || '')
      .toLocaleLowerCase(getLoc())
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Faz 11: Kategori Bazlı Esnek Limitler (Dijital Zarf) durum hesabı
  function computeCategoryLimitStatuses(state, breakdown) {
    const limits = (state && state.categoryLimits) || {};
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthDaysLeft = Math.max(0, lastDay - now.getDate());

    const spentByCat = {};
    ((breakdown && breakdown.categoryFlows) || []).forEach((cf) => {
      if (cf && cf.id) spentByCat[cf.id] = Number(cf.amountTry) || 0;
    });

    const items = [];
    const byId = {};

    (state.categories || []).forEach((cat) => {
      const limitTry = Number(limits[cat.id]) || 0;
      if (!(limitTry > 0)) return;
      const spentTry = spentByCat[cat.id] || 0;
      const pct = Math.round((spentTry / limitTry) * 100);
      const barPct = Math.min(100, Math.max(0, pct));
      const remainingTry = Math.max(0, limitTry - spentTry);
      const overTry = Math.max(0, spentTry - limitTry);
      const status = pct >= 100 ? 'exceeded' : pct >= 80 ? 'warning' : 'ok';

      const entry = {
        categoryId: cat.id,
        name: App.I18n ? App.I18n.translateCategoryName(cat) : cat.name,
        color: cat.color,
        icon: cat.icon,
        limitTry,
        spentTry,
        pct,
        barPct,
        remainingTry,
        overTry,
        monthDaysLeft,
        status,
      };
      items.push(entry);
      byId[cat.id] = entry;
    });

    items.sort((a, b) => b.pct - a.pct);

    return {
      items,
      byId,
      count: items.length,
      monthDaysLeft,
      exceededCount: items.filter((i) => i.status === 'exceeded').length,
      warningCount: items.filter((i) => i.status === 'warning').length,
    };
  }

  // Faz 11: Fatura & Abonelik Zam Dedektörü (abonelik düzenleme + arşiv kıyas)
  function computePriceHikes(state) {
    const items = [];
    const bySubId = {};
    const byExpId = {};

    // 1. Abonelik düzenleme takibinden gelen zamlar (%5 ve üzeri)
    (state.subscriptions || []).forEach((sub) => {
      if (!sub || !sub.active) return;
      const cur = Number(sub.amountTry) || 0;
      const prev = Number(sub.previousAmountTry) || 0;
      if (prev > 0 && cur > prev) {
        const pct = Math.round(((cur - prev) / prev) * 100);
        if (pct >= 5) {
          const diffTry = cur - prev;
          const monthlyImpactTry = sub.billingCycle === 'yearly' ? diffTry / 12 : diffTry;
          const hike = {
            kind: 'subscription',
            id: sub.id,
            title: sub.name,
            previousAmountTry: prev,
            currentAmountTry: cur,
            diffTry,
            monthlyImpactTry,
            pct,
            source: 'edit',
            changedAt: sub.lastAmountChangeAt || null,
          };
          items.push(hike);
          bySubId[sub.id] = hike;
        }
      }
    });

    // 2. Arşivdeki son dönem(ler)le normalize edilmiş başlık kıyaslaması (%5 ve üzeri)
    const archivedBaselines = {};
    const recentHistory = (Array.isArray(state.periodHistory) ? state.periodHistory : []).slice(0, 3);
    recentHistory.forEach((rep) => {
      if (!rep || !rep.itemBaselinesTry || typeof rep.itemBaselinesTry !== 'object') return;
      Object.keys(rep.itemBaselinesTry).forEach((rawKey) => {
        const k = normalizeTitleKey(rawKey);
        const val = Number(rep.itemBaselinesTry[rawKey]) || 0;
        if (k && val > 0 && !archivedBaselines[k]) {
          archivedBaselines[k] = { amountTry: val, label: rep.label || tt('hub.prevPeriod') };
        }
      });
    });

    // Abonelikleri arşivle kıyasla (henüz edit zammı yoksa)
    (state.subscriptions || []).forEach((sub) => {
      if (!sub || !sub.active || bySubId[sub.id]) return;
      const k = normalizeTitleKey(sub.name);
      const base = k ? archivedBaselines[k] : null;
      const cur = Number(sub.amountTry) || 0;
      if (base && cur > base.amountTry) {
        const pct = Math.round(((cur - base.amountTry) / base.amountTry) * 100);
        if (pct >= 5) {
          const diffTry = cur - base.amountTry;
          const monthlyImpactTry = sub.billingCycle === 'yearly' ? diffTry / 12 : diffTry;
          const hike = {
            kind: 'subscription',
            id: sub.id,
            title: sub.name,
            previousAmountTry: base.amountTry,
            currentAmountTry: cur,
            diffTry,
            monthlyImpactTry,
            pct,
            source: 'archive',
            comparedLabel: base.label,
          };
          items.push(hike);
          bySubId[sub.id] = hike;
        }
      }
    });

    // Güncel dönem giderlerini arşivle kıyasla (aynı başlıkta en son kayıt)
    const seenExpKeys = new Set();
    (state.expenses || []).forEach((exp) => {
      const k = normalizeTitleKey(exp.title);
      if (!k || seenExpKeys.has(k)) return;
      const base = archivedBaselines[k];
      const cur = Number(exp.amountTry) || 0;
      if (base && cur > base.amountTry) {
        const pct = Math.round(((cur - base.amountTry) / base.amountTry) * 100);
        if (pct >= 5) {
          seenExpKeys.add(k);
          const diffTry = cur - base.amountTry;
          const hike = {
            kind: 'expense',
            id: exp.id,
            title: exp.title,
            previousAmountTry: base.amountTry,
            currentAmountTry: cur,
            diffTry,
            monthlyImpactTry: diffTry,
            pct,
            source: 'archive',
            comparedLabel: base.label,
          };
          items.push(hike);
          byExpId[exp.id] = hike;
        }
      }
    });

    items.sort((a, b) => b.pct - a.pct);
    const totalMonthlyImpactTry = items.reduce((s, h) => s + (Number(h.monthlyImpactTry) || 0), 0);

    return {
      items,
      count: items.length,
      totalMonthlyImpactTry,
      bySubId,
      byExpId,
    };
  }

  // Tüm ekranların ve AI özetinin tek merkezden okuduğu önbellekli (memoized) canlı anlık görüntü
  function getSnapshot() {
    const state = App.Store.getState();
    const curLang = App.I18n ? App.I18n.getLang() : 'tr';
    if (cachedStateRef === state && cachedLang === curLang && cachedSnapshot) {
      return cachedSnapshot;
    }
    const incomeTotals = App.Store.getIncomeStatusTotals();
    const payments = App.Store.getPaymentBreakdown();
    const breakdown = App.Store.getBudgetBreakdown();
    const health = App.Store.getBudgetHealth();
    const nextIncoming = App.Cashflow ? App.Cashflow.getNextIncomingPayment(state) : null;
    const dueIncomes = App.Cashflow ? App.Cashflow.getDueExpectedIncomes(state) : [];
    const timeline = App.Cashflow
      ? App.Cashflow.buildCashflowTimeline(state)
      : { events: [], cashGapWarning: null };

    const projection =
      App.Features && App.Features.ProjectionModule
        ? App.Features.ProjectionModule.computeProjection(state, 0)
        : null;

    const daysLeftSafe = Math.max(1, health.cycle.daysLeft === 0 ? 30 : health.cycle.daysLeft);
    const dailySafeLimitTry = Math.max(0, payments.freeCashAfterUpcomingTry) / daysLeftSafe;

    const bufferBalanceTry = App.Store.getBufferLiveValueTry
      ? App.Store.getBufferLiveValueTry(state.buffer, state.rates)
      : Number(state.buffer && state.buffer.balanceTry) || 0;
    const bufferPeriodNetTry = Number(state.buffer && state.buffer.periodNetTry) || 0;

    // Hedef Kavanozları özeti (varlık kurlarından canlı değer; günlük harcama esnekliğini etkilemez)
    const goalsList = Array.isArray(state.goals) ? state.goals : [];
    const goalsSavedTry = goalsList.reduce(
      (s, g) => s + (App.Store.getGoalLiveSavedTry ? App.Store.getGoalLiveSavedTry(g, state.rates) : Number(g.savedTry) || 0),
      0
    );
    const goalsTargetTry = goalsList.reduce((s, g) => s + (Number(g.targetTry) || 0), 0);
    const goalsSummary = {
      count: goalsList.length,
      totalSavedTry: goalsSavedTry,
      totalTargetTry: goalsTargetTry,
      overallPct: goalsTargetTry > 0 ? Math.min(100, Math.round((goalsSavedTry / goalsTargetTry) * 100)) : 0,
    };

    // Aktif Borçlar özeti (borç yoksa 0)
    const debtsList = Array.isArray(state.debts) ? state.debts : [];
    const activeDebts = debtsList.filter((d) => (Number(d.remainingTry) || 0) > 0);
    const debtsRemainingTry = activeDebts.reduce((s, d) => s + (Number(d.remainingTry) || 0), 0);
    const debtsMonthlyTry = activeDebts.reduce((s, d) => s + (Number(d.monthlyPlannedTry) || 0), 0);
    const debtStrategy =
      activeDebts.length > 0 && App.Features && App.Features.DebtsModule && App.Features.DebtsModule.computeDebtStrategies
        ? App.Features.DebtsModule.computeDebtStrategies(activeDebts, 0)
        : null;
    const debtsSummary = {
      count: debtsList.length,
      activeCount: activeDebts.length,
      totalRemainingTry: debtsRemainingTry,
      monthlyPlannedTry: debtsMonthlyTry,
      estimatedMonths: debtsMonthlyTry > 0 ? Math.ceil(debtsRemainingTry / debtsMonthlyTry) : null,
      strategy: debtStrategy,
    };

    // Faz 10: 4 Türlü Hesap & Kartlar + Gerçek Kredi Kartı Taksitleri + Alacaklarım + Net Servet
    const rawAccounts = Array.isArray(state.accounts) ? state.accounts : [];
    const rawCardInst = Array.isArray(state.cardInstallments) ? state.cardInstallments : [];
    const enrichedCardInst = rawCardInst.map((ci) => {
      const futureBlockedTry = App.Store.getCardInstallmentFutureBlockedTry
        ? App.Store.getCardInstallmentFutureBlockedTry(ci, state.expenses)
        : Math.max(
            0,
            Math.round(((Number(ci.totalAmountTry) || 0) - (Number(ci.currentInstallment) || 1) * (Number(ci.monthlyAmountTry) || 0)) * 100) / 100
          );
      return { ...ci, futureBlockedTry };
    });

    const enrichedAccounts = rawAccounts.map((acc) => {
      const liveValueTry = App.Store.getAccountLiveValueTry
        ? App.Store.getAccountLiveValueTry(acc, state.rates)
        : acc.type === 'credit_card'
        ? 0
        : Number(acc.balanceTry) || 0;
      if (acc.type === 'credit_card') {
        const limitTry = Number(acc.limitTry) || 0;
        const debtTry = Number(acc.debtTry) || 0;
        const billedDebtTry = Math.min(debtTry, Math.max(0, Number(acc.billedDebtTry) || 0));
        const unbilledDebtTry = Math.max(0, debtTry - billedDebtTry);
        const dueAmountTry = billedDebtTry > 0 ? billedDebtTry : debtTry;
        const cardInstList = enrichedCardInst.filter((ci) => ci.accountId === acc.id);
        const futureInstallmentsTry = cardInstList.reduce((s, ci) => s + (Number(ci.futureBlockedTry) || 0), 0);
        const totalUsedLimitTry = debtTry + futureInstallmentsTry;
        const remainingLimitTry = Math.max(0, limitTry - totalUsedLimitTry);
        const usagePct = limitTry > 0 ? Math.min(100, Math.round((totalUsedLimitTry / limitTry) * 100)) : 0;
        const cycleInfo =
          App.Cashflow && App.Cashflow.getCreditCardCycleInfo
            ? App.Cashflow.getCreditCardCycleInfo(acc)
            : null;
        return {
          ...acc,
          liveValueTry: 0,
          billedDebtTry,
          unbilledDebtTry,
          dueAmountTry,
          cardInstallments: cardInstList,
          futureInstallmentsTry,
          totalUsedLimitTry,
          remainingLimitTry,
          usagePct,
          cycleInfo,
        };
      }
      if (acc.type === 'investment' && acc.assetType && acc.assetType !== 'TRY') {
        const costBasisTry = Math.max(0, Number(acc.costBasisTry) || 0);
        const gainTry = costBasisTry > 0 ? liveValueTry - costBasisTry : null;
        const gainPct = costBasisTry > 0 ? Math.round((gainTry / costBasisTry) * 100) : null;
        return { ...acc, liveValueTry, costBasisTry, gainTry, gainPct };
      }
      return { ...acc, liveValueTry };
    });

    const bankAccounts = enrichedAccounts.filter((a) => a.type === 'bank');
    const cashAccounts = enrichedAccounts.filter((a) => a.type === 'cash');
    const investmentAccounts = enrichedAccounts.filter((a) => a.type === 'investment');
    const creditCardAccounts = enrichedAccounts.filter((a) => a.type === 'credit_card');

    const bankTotalTry = bankAccounts.reduce((s, a) => s + a.liveValueTry, 0);
    const cashTotalTry = cashAccounts.reduce((s, a) => s + a.liveValueTry, 0);
    const investmentTotalTry = investmentAccounts.reduce((s, a) => s + a.liveValueTry, 0);
    const accountsTotalTry = bankTotalTry + cashTotalTry + investmentTotalTry;
    const creditCardCurrentDebtsTry = creditCardAccounts.reduce((s, a) => s + (Number(a.debtTry) || 0), 0);
    const creditCardFutureInstallmentsTry = creditCardAccounts.reduce(
      (s, a) => s + (Number(a.futureInstallmentsTry) || 0),
      0
    );
    const creditCardDebtsTry = creditCardCurrentDebtsTry + creditCardFutureInstallmentsTry;
    const creditCardLimitTotalTry = creditCardAccounts.reduce((s, a) => s + (Number(a.limitTry) || 0), 0);

    const accountsSummary = {
      count: enrichedAccounts.length,
      items: enrichedAccounts,
      bankAccounts,
      cashAccounts,
      investmentAccounts,
      creditCardAccounts,
      bankTotalTry,
      cashTotalTry,
      investmentTotalTry,
      accountsTotalTry,
      creditCardCurrentDebtsTry,
      creditCardFutureInstallmentsTry,
      creditCardInstallmentsCount: enrichedCardInst.length,
      creditCardDebtsTry,
      creditCardLimitTotalTry,
    };

    const rawReceivables = Array.isArray(state.receivables) ? state.receivables : [];
    const openReceivables = rawReceivables.filter((r) => r.status !== 'collected');
    const collectedReceivables = rawReceivables.filter((r) => r.status === 'collected');
    const receivablesTotalTry = openReceivables.reduce((s, r) => s + (Number(r.amountTry) || 0), 0);
    const receivablesSummary = {
      count: rawReceivables.length,
      openCount: openReceivables.length,
      collectedCount: collectedReceivables.length,
      openItems: openReceivables,
      collectedItems: collectedReceivables,
      openTotalTry: receivablesTotalTry,
    };

    const includeJars = state.netWorthIncludeJars !== false;
    const jarsTotalTry = bufferBalanceTry + goalsSavedTry;
    // Gerçek Net Servet yalnızca elde olan varlıklardan hesaplanır; bekleyen alacaklar ayrı döner
    const totalAssetsTry = accountsTotalTry + (includeJars ? jarsTotalTry : 0);
    const activeDebtsTry = debtsRemainingTry;
    const totalLiabilitiesTry = activeDebtsTry + creditCardDebtsTry;
    const netWorthTry = totalAssetsTry - totalLiabilitiesTry;

    // Varlık dağılımı (TL / Döviz / Gram Altın — yalnızca eldeki varlıklar)
    let allocTry = Math.max(0, bankTotalTry) + Math.max(0, cashTotalTry);
    let allocFx = 0;
    let allocGold = 0;

    investmentAccounts.forEach((acc) => {
      const val = Math.max(0, acc.liveValueTry);
      if (acc.assetType === 'GOLD') allocGold += val;
      else if (acc.assetType === 'USD' || acc.assetType === 'EUR' || acc.assetType === 'RUB') allocFx += val;
      else allocTry += val;
    });

    if (includeJars) {
      const bufAsset = (state.buffer && state.buffer.assetType) || 'TRY';
      if (bufAsset === 'GOLD') allocGold += Math.max(0, bufferBalanceTry);
      else if (bufAsset === 'USD' || bufAsset === 'EUR' || bufAsset === 'RUB') allocFx += Math.max(0, bufferBalanceTry);
      else allocTry += Math.max(0, bufferBalanceTry);

      goalsList.forEach((g) => {
        const gVal = Math.max(
          0,
          App.Store.getGoalLiveSavedTry ? App.Store.getGoalLiveSavedTry(g, state.rates) : Number(g.savedTry) || 0
        );
        if (g.assetType === 'GOLD') allocGold += gVal;
        else if (g.assetType === 'USD' || g.assetType === 'EUR' || g.assetType === 'RUB') allocFx += gVal;
        else allocTry += gVal;
      });
    }

    const allocTotal = allocTry + allocFx + allocGold;
    let tryPct = 0;
    let fxPct = 0;
    let goldPct = 0;
    if (allocTotal > 0) {
      const buckets = [
        { k: 'try', v: allocTry, exact: (allocTry / allocTotal) * 100 },
        { k: 'fx', v: allocFx, exact: (allocFx / allocTotal) * 100 },
        { k: 'gold', v: allocGold, exact: (allocGold / allocTotal) * 100 },
      ];
      buckets.forEach((b) => {
        b.floor = Math.floor(b.exact);
        b.rem = b.exact - b.floor;
      });
      let remPts = 100 - buckets.reduce((s, b) => s + b.floor, 0);
      buckets
        .slice()
        .sort((a, b) => b.rem - a.rem || b.v - a.v)
        .forEach((b) => {
          if (remPts > 0 && b.v > 0) {
            b.floor += 1;
            remPts -= 1;
          }
        });
      tryPct = buckets[0].floor;
      fxPct = buckets[1].floor;
      goldPct = buckets[2].floor;
    }
    const allocation = {
      tryTotal: allocTry,
      fxTotal: allocFx,
      goldTotal: allocGold,
      total: allocTotal,
      tryPct,
      fxPct,
      goldPct,
    };

    // En az 2 kapatılan dönemde netWorthTry kaydı varsa aydan aya gidiş çizgisi
    const archivedNetPoints = (Array.isArray(state.periodHistory) ? state.periodHistory : [])
      .filter((p) => p && Number.isFinite(Number(p.netWorthTry)))
      .slice(0, 12)
      .reverse()
      .map((p) => ({
        label: p.label || tt('hub.periodFallback'),
        netWorthTry: Number(p.netWorthTry),
        isCurrent: false,
      }));
    const trendPoints =
      archivedNetPoints.length >= 2
        ? [...archivedNetPoints, { label: tt('hub.now'), netWorthTry, isCurrent: true }]
        : [];
    const lastArchivedNetWorthTry =
      archivedNetPoints.length > 0 ? archivedNetPoints[archivedNetPoints.length - 1].netWorthTry : null;

    const netWorthSummary = {
      accountsTotalTry,
      jarsTotalTry,
      includeJars,
      pendingReceivablesTry: receivablesTotalTry,
      totalAssetsTry,
      activeDebtsTry,
      creditCardDebtsTry,
      totalLiabilitiesTry,
      netWorthTry,
      allocation,
      trendPoints,
      hasTrend: trendPoints.length >= 3,
      deltaFromLastPeriodTry:
        lastArchivedNetWorthTry != null ? netWorthTry - lastArchivedNetWorthTry : null,
    };

    // Kişisel Enflasyon Nabzı (yalnızca arşivde en az 2 dönem varsa)
    const hist = Array.isArray(state.periodHistory) ? state.periodHistory : [];
    let inflationPulse = null;
    if (hist.length >= 2) {
      const latest = hist[0];
      const priors = hist.slice(1, 6);
      const latestBasket = Number(latest.paidTry) || Number(latest.totalExpensesTry) || 0;
      const priorAvgBasket =
        priors.reduce((s, r) => s + (Number(r.paidTry) || Number(r.totalExpensesTry) || 0), 0) / priors.length;
      const overallPct = priorAvgBasket > 0 ? Math.round(((latestBasket - priorAvgBasket) / priorAvgBasket) * 100) : 0;

      const latestCats = latest.categoryTotalsTry || (latest.topCategoryName ? { [latest.topCategoryName]: Number(latest.topCategoryAmountTry) || 0 } : {});
      const catChanges = [];
      Object.keys(latestCats).forEach((catName) => {
        const curVal = Number(latestCats[catName]) || 0;
        if (curVal <= 0) return;
        const priorVals = priors
          .map((p) => {
            if (p.categoryTotalsTry && p.categoryTotalsTry[catName] != null) return Number(p.categoryTotalsTry[catName]) || 0;
            if (p.topCategoryName === catName) return Number(p.topCategoryAmountTry) || 0;
            return 0;
          })
          .filter((v) => v > 0);
        if (priorVals.length === 0) return;
        const avgPrior = priorVals.reduce((a, b) => a + b, 0) / priorVals.length;
        if (avgPrior > 0) {
          const pct = Math.round(((curVal - avgPrior) / avgPrior) * 100);
          if (pct > 0) catChanges.push({ name: catName, pct });
        }
      });
      catChanges.sort((a, b) => b.pct - a.pct);
      inflationPulse = {
        overallPct,
        topRisers: catChanges.slice(0, 2),
        comparedCount: priors.length,
        latestLabel: latest.label,
      };
    }

    // Emek Saati Modu hesabı (gelir 0 veya mod kapalıysa aktif olmaz)
    const wh = state.workHours || { enabled: false, monthlyHours: 180 };
    const monthlyHours = Math.max(1, Number(wh.monthlyHours) || 180);
    const hourlyNetTry = incomeTotals.totalTry > 0 ? incomeTotals.totalTry / monthlyHours : 0;
    const laborInfo = {
      enabled: Boolean(wh.enabled),
      monthlyHours,
      hourlyNetTry,
      active: Boolean(wh.enabled) && hourlyNetTry > 0,
    };

    const memoryHints = buildPeriodMemoryHints(state);
    const estimatedFlow = buildEstimatedFlow(state, payments, health, projection);
    const categoryLimitsSummary = computeCategoryLimitStatuses(state, breakdown);
    const priceHikes = computePriceHikes(state);

    // Gelişmiş Abonelik Özet Panosu (Gerçek Aylık Yük, Yıllık Maliyet, Bu Ay Kalan Çekim, Kategori Dağılımı)
    const SUB_CAT_COLORS = {
      'Eğlence': '#ef4444',
      'Yapay Zeka': '#6366f1',
      'Müzik': '#10b981',
      'Bulut': '#0ea5e9',
      'Oyun': '#22c55e',
      'Yaşam': '#f59e0b',
      'Diğer': '#94a3b8',
    };
    const nowDt = new Date();
    const todayIso = App.Utils.getTodayIso();
    const curPeriodKey = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}`;
    let monthlyLoadTry = 0;
    let remainingThisMonthTry = 0;
    let activeCount = 0;
    let trialCount = 0;
    let pausedCount = 0;
    const catTotals = {};
    const nextCandidates = [];

    (state.subscriptions || []).forEach((s) => {
      const st = s.status || (s.active === false ? 'paused' : 'active');
      const totalCycleTry = App.Store.getSubscriptionCycleTotalTry
        ? App.Store.getSubscriptionCycleTotalTry(s, state)
        : Number(s.amountTry) || 0;
      const myCycleTry = App.Store.getSubscriptionMyCycleTry
        ? App.Store.getSubscriptionMyCycleTry(s, state)
        : totalCycleTry;
      const monthlyTry = App.Store.getSubscriptionMonthlyTry
        ? App.Store.getSubscriptionMonthlyTry(s, state)
        : s.billingCycle === 'yearly'
        ? myCycleTry / 12
        : s.billingCycle === 'quarterly'
        ? myCycleTry / 3
        : myCycleTry;

      if (st === 'paused') {
        pausedCount++;
        return;
      }
      if (st === 'trial') {
        trialCount++;
        if (s.trialEndDate) {
          const tParts = s.trialEndDate.split('-');
          const tDt = new Date(Number(tParts[0]), Number(tParts[1]) - 1, Number(tParts[2]));
          const diffDays = Math.ceil((tDt - new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate())) / 86400000);
          nextCandidates.push({
            id: s.id,
            name: s.name,
            planName: s.planName || '',
            daysLeft: Math.max(0, diffDays),
            dateLabel: s.trialEndDate,
            amountTry: myCycleTry,
            isTrial: true,
          });
        }
        return;
      }

      activeCount++;
      monthlyLoadTry += monthlyTry;

      const catKey = s.serviceCategory || 'Diğer';
      catTotals[catKey] = (catTotals[catKey] || 0) + monthlyTry;

      const isPaidThisMonth = s.paymentStatus === 'paid' || s.lastPaidPeriodKey === curPeriodKey;
      if (!isPaidThisMonth) {
        const isDueThisMonth =
          s.billingCycle === 'monthly' ||
          (s.billingCycle === 'yearly' && (s.renewalMonth || 1) === nowDt.getMonth() + 1) ||
          (s.billingCycle === 'quarterly' && ((nowDt.getMonth() + 1 - (s.renewalMonth || 1) + 12) % 3 === 0));
        if (isDueThisMonth) {
          remainingThisMonthTry += myCycleTry;
        }
      }

      const cd = App.Utils.getPaydayCountdown(s.renewalDay || 1);
      nextCandidates.push({
        id: s.id,
        name: s.name,
        planName: s.planName || '',
        daysLeft: cd.daysLeft,
        dateLabel: cd.dateLabel,
        amountTry: myCycleTry,
        isTrial: false,
      });
    });

    nextCandidates.sort((a, b) => a.daysLeft - b.daysLeft);
    const categoryBreakdown = Object.keys(catTotals)
      .map((name) => ({
        name,
        amountTry: catTotals[name],
        pct: monthlyLoadTry > 0 ? Math.round((catTotals[name] / monthlyLoadTry) * 100) : 0,
        color: SUB_CAT_COLORS[name] || '#6366f1',
      }))
      .sort((a, b) => b.amountTry - a.amountTry);

    const subscriptionsSummary = {
      monthlyLoadTry,
      yearlyTotalTry: monthlyLoadTry * 12,
      remainingThisMonthTry,
      nextRenewal: nextCandidates[0] || null,
      activeCount,
      trialCount,
      pausedCount,
      totalCount: (state.subscriptions || []).length,
      categoryBreakdown,
      todayIso,
    };

    cachedStateRef = state;
    cachedLang = curLang;
    cachedSnapshot = {
      state,
      incomeTotals,
      payments,
      breakdown,
      health,
      nextIncoming,
      dueIncomes,
      timeline,
      projection,
      dailySafeLimitTry,
      bufferBalanceTry,
      bufferPeriodNetTry,
      goalsSummary,
      debtsSummary,
      accountsSummary,
      receivablesSummary,
      netWorthSummary,
      categoryLimitsSummary,
      priceHikes,
      subscriptionsSummary,
      inflationPulse,
      laborInfo,
      memoryHints,
      estimatedFlow,
    };
    return cachedSnapshot;
  }

  function getCategoryLimitStatuses() {
    return getSnapshot().categoryLimitsSummary;
  }

  function formatLaborShort(amountTry) {
    const snap = getSnapshot();
    if (!snap.laborInfo || !snap.laborInfo.active) return '';
    const hrs = (Number(amountTry) || 0) / snap.laborInfo.hourlyNetTry;
    if (!(hrs > 0)) return '';
    if (hrs < 1) {
      const mins = Math.max(1, Math.round(hrs * 60));
      return tt('hub.laborShortMin', { mins });
    }
    const rounded = Math.round(hrs * 10) / 10;
    return tt('hub.laborShortHr', { hrs: rounded.toLocaleString(getLoc(), { maximumFractionDigits: 1 }) });
  }

  function formatLaborSentence(amountTry) {
    const snap = getSnapshot();
    if (!snap.laborInfo || !snap.laborInfo.active) return '';
    const hrs = (Number(amountTry) || 0) / snap.laborInfo.hourlyNetTry;
    if (!(hrs > 0)) return '';
    const totalMins = Math.max(1, Math.round(hrs * 60));
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    const workDays = hrs / 8;
    const timePart =
      h > 0
        ? m > 0
          ? tt('hub.laborTimeHrMin', { h, m })
          : tt('hub.laborTimeHr', { h })
        : tt('hub.laborTimeMin', { m });
    const dayPart =
      workDays >= 1
        ? tt('hub.laborWorkDays', { days: workDays.toLocaleString(getLoc(), { maximumFractionDigits: 1 }) })
        : '';
    return tt('hub.laborSentence', { time: timePart, dayPart });
  }

  function convertTry(amountTry) {
    const s = App.Store.getState();
    return App.Utils.fromTry(amountTry, s.currency, s.rates);
  }

  function formatTry(amountTry) {
    return App.Utils.formatMoney(amountTry, App.Store.getState());
  }

  // Opsiyonel AI için seçili para biriminde zengin ama kompakt özet metni üretir
  function buildAiContextSummary() {
    const snap = getSnapshot();
    const { state, incomeTotals, payments, breakdown, health, dailySafeLimitTry, bufferBalanceTry, timeline } = snap;
    const { formatMoney } = App.Utils;
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;

    const topCats = breakdown.categoryFlows
      .slice(0, 5)
      .map((c) => `${c.name}: ${formatMoney(c.amountTry, state)} (%${Math.round(c.percentOfIncome || c.percentOfExpenses)})`)
      .join(', ');

    const upcomingOut = timeline.events
      .filter((e) => e.type !== 'income')
      .slice(0, 5)
      .map((e) => `${e.dateLabel} ${e.title}: ${formatMoney(e.amountTry, state)}`)
      .join(' | ');

    const keyfiTry = state.expenses
      .filter((e) => e.tagId === 'tag_keyfi')
      .reduce((s, e) => s + (Number(e.amountTry) || 0), 0);

    const leakThreshold = Number(state.leakThresholdTry) || 250;
    const smallExps = state.expenses.filter(
      (e) => (Number(e.amountTry) || 0) > 0 && (Number(e.amountTry) || 0) <= leakThreshold
    );
    const smallTotal = smallExps.reduce((s, e) => s + (Number(e.amountTry) || 0), 0);

    const lastRep = (state.periodHistory && state.periodHistory[0]) || null;

    const lines = [
      tt('hub.aiCurrency', { currency: curr.label }),
      tt('hub.aiIncome', {
        received: formatMoney(incomeTotals.receivedTry, state),
        expected: formatMoney(incomeTotals.expectedTry, state),
      }),
      tt('hub.aiExpenses', {
        paid: formatMoney(payments.paidTry, state),
        upcoming: formatMoney(payments.upcomingTry, state),
      }),
      tt('hub.aiCashFlex', {
        cash: formatMoney(payments.cashOnHandTry, state),
        free: formatMoney(payments.freeCashAfterUpcomingTry, state),
      }),
      tt('hub.aiBufferDaily', {
        buffer: formatMoney(bufferBalanceTry, state),
        daily: formatMoney(dailySafeLimitTry, state),
        days: health.cycle.daysLeft,
      }),
      tt('hub.aiStatusPlan', {
        badge: health.badge,
        cycle: health.cycleProgressPct,
        spend: health.rawSpendPct || 0,
        model: state.budgetModel,
      }),
    ];

    if (topCats) lines.push(tt('hub.aiTopCats', { list: topCats }));
    if (upcomingOut) lines.push(tt('hub.aiUpcomingOut', { list: upcomingOut }));
    if (timeline.cashDipPoint) {
      lines.push(
        tt('hub.aiCashDip', {
          date: timeline.cashDipPoint.dateLabel,
          amount: formatMoney(timeline.cashDipPoint.minBalanceTry, state),
          trigger: timeline.cashDipPoint.triggerTitle,
        })
      );
    }
    if (keyfiTry > 0 || smallTotal > 0) {
      lines.push(
        tt('hub.aiDiscretionarySmall', {
          disc: formatMoney(keyfiTry, state),
          count: smallExps.length,
          small: formatMoney(smallTotal, state),
        })
      );
    }
    if (snap.goalsSummary && snap.goalsSummary.count > 0) {
      lines.push(
        tt('hub.aiGoals', {
          count: snap.goalsSummary.count,
          saved: formatMoney(snap.goalsSummary.totalSavedTry, state),
          target: formatMoney(snap.goalsSummary.totalTargetTry, state),
          pct: snap.goalsSummary.overallPct,
        })
      );
    }
    if (snap.debtsSummary && snap.debtsSummary.activeCount > 0) {
      const mText = snap.debtsSummary.estimatedMonths
        ? tt('hub.aiDebtsMonths', { months: snap.debtsSummary.estimatedMonths })
        : '';
      lines.push(
        tt('hub.aiDebts', {
          count: snap.debtsSummary.activeCount,
          remaining: formatMoney(snap.debtsSummary.totalRemainingTry, state),
          monthly: formatMoney(snap.debtsSummary.monthlyPlannedTry, state),
          months: mText,
        })
      );
      const st = snap.debtsSummary.strategy;
      if (st && (st.snowball.solvable || st.avalanche.solvable)) {
        const snowFirst = st.snowball.payoffOrder[0] ? st.snowball.payoffOrder[0].title : '-';
        const avFirst = st.avalanche.payoffOrder[0] ? st.avalanche.payoffOrder[0].title : '-';
        lines.push(
          tt('hub.aiDebtStrategy', {
            snowMonths: st.snowball.months,
            snowFirst,
            avMonths: st.avalanche.months,
            avFirst,
            freed: formatMoney(st.freedMonthlyTry, state),
          })
        );
      }
    }
    if (snap.inflationPulse) {
      const risers = snap.inflationPulse.topRisers.map((r) => `${r.name} +${tt('assets.pctFmt', { pct: r.pct })}`).join(', ');
      lines.push(
        tt('hub.aiInflation', {
          label: snap.inflationPulse.latestLabel,
          count: snap.inflationPulse.comparedCount,
          sign: snap.inflationPulse.overallPct >= 0 ? '+' : '',
          pct: snap.inflationPulse.overallPct,
          risers: risers ? tt('hub.aiInflationRisers', { list: risers }) : '',
        })
      );
    }
    if (Array.isArray(state.lifeEvents) && state.lifeEvents.length > 0) {
      const evTxt = state.lifeEvents
        .slice(0, 4)
        .map((e) => `${e.monthKey} ${e.title}`)
        .join(', ');
      lines.push(tt('hub.aiLifeEvents', { count: state.lifeEvents.length, list: evTxt }));
    }
    if (snap.netWorthSummary && (snap.accountsSummary.count > 0 || snap.receivablesSummary.openCount > 0 || snap.netWorthSummary.totalAssetsTry > 0)) {
      const nw = snap.netWorthSummary;
      const ccCount = snap.accountsSummary.creditCardAccounts.length;
      const alloc = nw.allocation;
      const allocStr =
        alloc.total > 0
          ? tt('hub.aiAlloc', { tryPct: alloc.tryPct, fxPct: alloc.fxPct, goldPct: alloc.goldPct })
          : '';
      const pendingRecPart =
        nw.pendingReceivablesTry > 0
          ? tt('hub.aiPendingRec', {
              amount: formatMoney(nw.pendingReceivablesTry, state),
              count: snap.receivablesSummary.openCount,
            })
          : '';
      lines.push(
        tt('hub.aiNetWorth', {
          netWorth: formatMoney(nw.netWorthTry, state),
          assets: formatMoney(nw.totalAssetsTry, state),
          liabilities: formatMoney(nw.totalLiabilitiesTry, state),
          jarsNote: nw.includeJars ? tt('hub.aiJarsIncluded') : tt('hub.aiJarsExcluded'),
          alloc: allocStr,
          pendingRec: pendingRecPart,
        })
      );
      if (ccCount > 0) {
        const totalBilled = snap.accountsSummary.creditCardAccounts.reduce((s, c) => s + (c.billedDebtTry || 0), 0);
        const futTry = snap.accountsSummary.creditCardFutureInstallmentsTry || 0;
        const billedPart = totalBilled > 0 ? tt('hub.aiCcBilled', { amount: formatMoney(totalBilled, state) }) : '';
        const futPart =
          futTry > 0
            ? tt('hub.aiCcFuture', {
                amount: formatMoney(futTry, state),
                count: snap.accountsSummary.creditCardInstallmentsCount,
              })
            : '';
        lines.push(
          tt('hub.aiCreditCards', {
            count: ccCount,
            debt: formatMoney(snap.accountsSummary.creditCardCurrentDebtsTry, state),
            billed: billedPart,
            future: futPart,
            limit: formatMoney(snap.accountsSummary.creditCardLimitTotalTry, state),
          })
        );
      }
      const trackedInv = snap.accountsSummary.investmentAccounts.filter((a) => a.costBasisTry > 0 && a.gainTry !== null);
      if (trackedInv.length > 0) {
        const invStr = trackedInv
          .slice(0, 3)
          .map(
            (a) =>
              `${a.name} ${a.gainPct >= 0 ? '+' : '-'}${tt('assets.pctFmt', { pct: Math.abs(a.gainPct) })} (${a.gainTry >= 0 ? '+' : ''}${formatMoney(a.gainTry, state)})`
          )
          .join(', ');
        lines.push(tt('hub.aiInvestmentReturn', { list: invStr }));
      }
    }
    if (snap.categoryLimitsSummary && snap.categoryLimitsSummary.count > 0) {
      const limParts = snap.categoryLimitsSummary.items
        .slice(0, 5)
        .map((l) => {
          const stTxt =
            l.status === 'exceeded'
              ? tt('hub.aiCatLimitExceeded', { over: formatMoney(l.overTry, state) })
              : l.status === 'warning'
              ? tt('hub.aiCatLimitWarn', { pct: l.pct, days: l.monthDaysLeft })
              : tt('hub.aiCatLimitOk', { pct: l.pct });
          return `${l.name}: ${formatMoney(l.spentTry, state)}/${formatMoney(l.limitTry, state)} [${stTxt}]`;
        })
        .join(', ');
      lines.push(tt('hub.aiCatLimits', { count: snap.categoryLimitsSummary.count, list: limParts }));
    }
    if (snap.priceHikes && snap.priceHikes.count > 0) {
      const hikeParts = snap.priceHikes.items
        .slice(0, 4)
        .map((h) => `${h.title} +${tt('assets.pctFmt', { pct: h.pct })} (${formatMoney(h.previousAmountTry, state)} → ${formatMoney(h.currentAmountTry, state)})`)
        .join(', ');
      lines.push(
        tt('hub.aiPriceHikes', {
          count: snap.priceHikes.count,
          impact: formatMoney(snap.priceHikes.totalMonthlyImpactTry, state),
          list: hikeParts,
        })
      );
    }
    if (snap.laborInfo && snap.laborInfo.active) {
      lines.push(
        tt('hub.aiLaborMode', {
          hours: snap.laborInfo.monthlyHours,
          hourly: formatMoney(snap.laborInfo.hourlyNetTry, state),
        })
      );
    }
    if (lastRep) {
      lines.push(
        tt('hub.aiLastPeriod', {
          label: lastRep.label,
          received: formatMoney(lastRep.receivedIncomeTry, state),
          paid: formatMoney(lastRep.paidTry, state),
          disc: lastRep.discretionaryPct || 0,
          topCat: lastRep.topCategoryName || '-',
        })
      );
    }

    return lines.join('\n');
  }

  App.Hub = {
    getSnapshot,
    getCategoryLimitStatuses,
    convertTry,
    formatTry,
    formatLaborShort,
    formatLaborSentence,
    buildPeriodMemoryHints,
    buildAiContextSummary,
  };
})(window);
