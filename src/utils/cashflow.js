/* ==========================================================================
   MaaşAkışı - Çoklu Gelir, Hafta Sonu Kuralı, Takvim ve Nakit Boşluğu Motoru
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getLoc = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');

  const FREQUENCY_LABELS = {
    get monthly() { return tt('cashflow.freqMonthly'); },
    get biweekly() { return tt('cashflow.freqBiweekly'); },
    get weekly() { return tt('cashflow.freqWeekly'); },
    get yearly() { return tt('cashflow.freqYearly'); },
    get once() { return tt('cashflow.freqOnce'); },
  };

  const WEEKEND_RULE_LABELS = {
    get none() { return tt('cashflow.wkNone'); },
    get prev_friday() { return tt('cashflow.wkPrevFriday'); },
    get next_monday() { return tt('cashflow.wkNextMonday'); },
  };

  function startOfDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function parseIsoDate(iso) {
    if (!iso) return startOfDay(new Date());
    const p = String(iso).split('-');
    if (p.length !== 3) return startOfDay(new Date());
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function clampMonthDate(year, month, day) {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(Math.max(1, day), lastDay));
  }

  function applyWeekendRule(date, rule) {
    const d = startOfDay(date);
    const dow = d.getDay(); // 0 = Pazar, 6 = Cumartesi
    if (rule === 'prev_friday') {
      if (dow === 6) d.setDate(d.getDate() - 1);
      else if (dow === 0) d.setDate(d.getDate() - 2);
    } else if (rule === 'next_monday') {
      if (dow === 6) d.setDate(d.getDate() + 2);
      else if (dow === 0) d.setDate(d.getDate() + 1);
    }
    return d;
  }

  function formatShortDateTr(date) {
    return new Intl.DateTimeFormat(getLoc(), {
      day: 'numeric',
      month: 'short',
    }).format(date);
  }

  function formatWeekdayShortTr(date) {
    return new Intl.DateTimeFormat(getLoc(), {
      weekday: 'short',
    }).format(date);
  }

  function diffDays(a, b) {
    return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / (1000 * 60 * 60 * 24));
  }

  // Değişken veya sabit gelir kaleminin tek gelişteki efektif TL tutarı
  function getEffectiveItemAmountTry(item) {
    if (!item) return 0;
    if (item.amountType === 'variable') {
      const est = Number(item.amountTry) || 0;
      if (est > 0) return est;
      const min = Number(item.minAmountTry) || 0;
      const max = Number(item.maxAmountTry) || 0;
      if (min > 0 && max > 0) return (min + max) / 2;
      return Math.max(min, max, 0);
    }
    return Math.max(0, Number(item.amountTry) || 0);
  }

  // Aylık bütçe toplamı için normalize edilmiş TL tutarı
  function getMonthlyNormalizedTry(item) {
    const single = getEffectiveItemAmountTry(item);
    const freq = item.frequency || 'monthly';
    if (freq === 'biweekly') return single * 2;
    if (freq === 'weekly') return single * 4;
    if (freq === 'yearly') return single / 12;
    return single; // monthly veya once
  }

  // Bir gelir kaleminin bugünden (>= today) sonraki ilk geliş tarihini hesaplar
  function getNextIncomeOccurrence(item, refToday) {
    const today = startOfDay(refToday || new Date());
    const freq = item.frequency || 'monthly';
    const rule = item.weekendRule || 'none';
    const day = Math.min(31, Math.max(1, Number(item.dayOfMonth) || 15));

    let rawDate;
    let adjusted;

    if (freq === 'monthly') {
      rawDate = clampMonthDate(today.getFullYear(), today.getMonth(), day);
      adjusted = applyWeekendRule(rawDate, rule);
      if (adjusted.getTime() < today.getTime()) {
        rawDate = clampMonthDate(today.getFullYear(), today.getMonth() + 1, day);
        adjusted = applyWeekendRule(rawDate, rule);
      }
    } else if (freq === 'biweekly' || freq === 'weekly') {
      const step = freq === 'biweekly' ? 14 : 7;
      rawDate = parseIsoDate(item.anchorDate);
      let guard = 0;
      while (applyWeekendRule(rawDate, rule).getTime() < today.getTime() && guard < 400) {
        rawDate.setDate(rawDate.getDate() + step);
        guard++;
      }
      adjusted = applyWeekendRule(rawDate, rule);
    } else if (freq === 'yearly') {
      const anchor = parseIsoDate(item.anchorDate);
      rawDate = clampMonthDate(today.getFullYear(), anchor.getMonth(), anchor.getDate());
      adjusted = applyWeekendRule(rawDate, rule);
      if (adjusted.getTime() < today.getTime()) {
        rawDate = clampMonthDate(today.getFullYear() + 1, anchor.getMonth(), anchor.getDate());
        adjusted = applyWeekendRule(rawDate, rule);
      }
    } else {
      // once (Tek seferlik)
      rawDate = parseIsoDate(item.anchorDate);
      adjusted = applyWeekendRule(rawDate, rule);
    }

    const daysLeft = diffDays(today, adjusted);
    const shifted = rawDate.getTime() !== adjusted.getTime();

    return {
      date: adjusted,
      daysLeft,
      dateLabel: formatShortDateTr(adjusted),
      weekdayLabel: formatWeekdayShortTr(adjusted),
      shifted,
      isPast: daysLeft < 0,
    };
  }

  // Aktif moddaki normalize gelir listesini döndürür (tek gelir veya çoklu kalemler)
  function getActiveIncomeEntries(state) {
    if (state.incomeMode === 'single') {
      const amt = Math.max(0, Number(state.singleIncomeTry) || 0);
      if (amt <= 0) return [];
      return [
        {
          id: 'single_income',
          title: tt('cashflow.singleIncomeTitle'),
          amountType: 'fixed',
          amountTry: amt,
          minAmountTry: 0,
          maxAmountTry: 0,
          frequency: state.singleFrequency || 'monthly',
          dayOfMonth: state.payday || 15,
          anchorDate: state.singleAnchorDate || App.Utils.getTodayIso(),
          weekendRule: state.singleWeekendRule || 'none',
          status: state.singleIncomeStatus || 'received',
          isPrimary: true,
        },
      ];
    }
    return (state.incomeItems || [])
      .filter((i) => getEffectiveItemAmountTry(i) > 0)
      .map((i) =>
        i.id === 'inc_ana' && i.title === 'Maaş'
          ? { ...i, title: tt('income.defaultSalaryTitle') }
          : i
      );
  }

  // Alındı (Cebimde) ve Bekleniyor (Gelecek) toplamları
  function getIncomeStatusTotals(state) {
    const entries = getActiveIncomeEntries(state);
    let receivedTry = 0;
    let expectedTry = 0;
    let minTotalTry = 0;
    let maxTotalTry = 0;
    let hasVariable = false;

    entries.forEach((item) => {
      const norm = getMonthlyNormalizedTry(item);
      if (item.status === 'expected') expectedTry += norm;
      else receivedTry += norm;

      if (item.amountType === 'variable') {
        hasVariable = true;
        const mult =
          item.frequency === 'biweekly'
            ? 2
            : item.frequency === 'weekly'
            ? 4
            : item.frequency === 'yearly'
            ? 1 / 12
            : 1;
        minTotalTry += (Number(item.minAmountTry) || getEffectiveItemAmountTry(item)) * mult;
        maxTotalTry += (Number(item.maxAmountTry) || getEffectiveItemAmountTry(item)) * mult;
      } else {
        minTotalTry += norm;
        maxTotalTry += norm;
      }
    });

    return {
      receivedTry,
      expectedTry,
      totalTry: receivedTry + expectedTry,
      minTotalTry,
      maxTotalTry,
      hasVariable,
      entries,
    };
  }

  // Sıradaki en yakın para girişi
  function getNextIncomingPayment(state) {
    const entries = getActiveIncomeEntries(state);
    if (entries.length === 0) return null;

    const today = startOfDay(new Date());
    const candidates = entries
      .map((item) => {
        const occ = getNextIncomeOccurrence(item, today);
        return {
          id: item.id,
          title: item.title,
          amountTry: getEffectiveItemAmountTry(item),
          isVariable: item.amountType === 'variable',
          status: item.status || 'received',
          ...occ,
        };
      })
      .filter((c) => !c.isPast)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    // Önce "Bekleniyor" durumunda olan en yakın geliri, yoksa sıradaki en yakın düzenli geliri göster
    const expectedNext = candidates.find((c) => c.status === 'expected');
    return expectedNext || candidates[0] || null;
  }

  // Planlanan tarihi gelmiş veya geçmiş ama hâlâ "Bekleniyor" durumundaki gelirler
  function getDueExpectedIncomes(state) {
    const today = startOfDay(new Date());
    const entries = getActiveIncomeEntries(state);
    const dueList = [];

    entries.forEach((item) => {
      if (item.status !== 'expected') return;
      const freq = item.frequency || 'monthly';
      const rule = item.weekendRule || 'none';
      let scheduledDate;

      if (freq === 'monthly') {
        const day = Math.min(31, Math.max(1, Number(item.dayOfMonth) || 15));
        scheduledDate = applyWeekendRule(
          clampMonthDate(today.getFullYear(), today.getMonth(), day),
          rule
        );
        // Ay geçişinde (ör. ayın 28'i gecikip 2 Ocak'a geçildiyse) önceki ayın geciken gününü yakala
        if (diffDays(today, scheduledDate) > 0) {
          const prevScheduled = applyWeekendRule(
            clampMonthDate(today.getFullYear(), today.getMonth() - 1, day),
            rule
          );
          const prevDelta = diffDays(today, prevScheduled);
          if (prevDelta <= 0 && Math.abs(prevDelta) <= 10) {
            scheduledDate = prevScheduled;
          }
        }
      } else if (freq === 'weekly' || freq === 'biweekly') {
        const step = freq === 'biweekly' ? 14 : 7;
        const raw = parseIsoDate(item.anchorDate);
        let latestDue = null;
        let guard = 0;
        while (applyWeekendRule(raw, rule).getTime() <= today.getTime() && guard < 400) {
          latestDue = applyWeekendRule(raw, rule);
          raw.setDate(raw.getDate() + step);
          guard++;
        }
        scheduledDate = latestDue || applyWeekendRule(parseIsoDate(item.anchorDate), rule);
      } else if (freq === 'yearly') {
        const anchor = parseIsoDate(item.anchorDate);
        scheduledDate = applyWeekendRule(
          clampMonthDate(today.getFullYear(), anchor.getMonth(), anchor.getDate()),
          rule
        );
      } else {
        scheduledDate = applyWeekendRule(parseIsoDate(item.anchorDate), rule);
      }

      const deltaDays = diffDays(today, scheduledDate);
      if (deltaDays <= 0) {
        dueList.push({
          id: item.id,
          title: item.title,
          amountTry: getEffectiveItemAmountTry(item),
          scheduledDate,
          dateLabel: formatShortDateTr(scheduledDate),
          daysOverdue: Math.abs(deltaDays),
          isSingle: item.id === 'single_income',
        });
      }
    });

    return dueList;
  }

  // Önümüzdeki 30 günün Nakit Akışı Zaman Çizelgesi + Nakit Sıkışması Riski
  function buildCashflowTimeline(state) {
    const today = startOfDay(new Date());
    const horizonEnd = new Date(today);
    horizonEnd.setDate(horizonEnd.getDate() + 30);

    const events = [];
    const entries = getActiveIncomeEntries(state);

    // 1. Önümüzdeki 30 gündeki gelir girişleri
    entries.forEach((item) => {
      const freq = item.frequency || 'monthly';
      const rule = item.weekendRule || 'none';
      const amt = getEffectiveItemAmountTry(item);
      if (amt <= 0) return;

      const occ = getNextIncomeOccurrence(item, today);
      if (!occ.isPast && occ.date.getTime() <= horizonEnd.getTime()) {
        events.push({
          type: 'income',
          title: item.title,
          amountTry: amt,
          date: occ.date,
          dateLabel: occ.dateLabel,
          weekdayLabel: occ.weekdayLabel,
          daysLeft: occ.daysLeft,
          status: item.status || 'received',
          shifted: occ.shifted,
          isVariable: item.amountType === 'variable',
        });

        // Haftalık veya 2 haftalık ise 30 gün içindeki diğer tekrarları da ekle
        if (freq === 'weekly' || freq === 'biweekly') {
          const step = freq === 'weekly' ? 7 : 14;
          let nextRaw = new Date(occ.date);
          for (let k = 0; k < 4; k++) {
            nextRaw.setDate(nextRaw.getDate() + step);
            const adj = applyWeekendRule(nextRaw, rule);
            if (adj.getTime() <= horizonEnd.getTime()) {
              events.push({
                type: 'income',
                title: item.title,
                amountTry: amt,
                date: adj,
                dateLabel: formatShortDateTr(adj),
                weekdayLabel: formatWeekdayShortTr(adj),
                daysLeft: diffDays(today, adj),
                status: 'expected',
                shifted: nextRaw.getTime() !== adj.getTime(),
                isVariable: item.amountType === 'variable',
              });
            }
          }
        }
      }
    });

    // 2. Aktif ve henüz ödenmemiş Abonelik yenilemeleri (Aylık ve Yıllık)
    (state.subscriptions || [])
      .filter((s) => s.active && s.paymentStatus !== 'paid' && (Number(s.amountTry) || 0) > 0)
      .forEach((sub) => {
        const day = Math.min(31, Math.max(1, Number(sub.renewalDay) || 1));
        let dt;
        if (sub.billingCycle === 'yearly') {
          const mIdx = Math.min(11, Math.max(0, (Number(sub.renewalMonth) || 1) - 1));
          dt = clampMonthDate(today.getFullYear(), mIdx, day);
          if (dt.getTime() < today.getTime()) {
            dt = clampMonthDate(today.getFullYear() + 1, mIdx, day);
          }
        } else {
          dt = clampMonthDate(today.getFullYear(), today.getMonth(), day);
          if (dt.getTime() < today.getTime()) {
            dt = clampMonthDate(today.getFullYear(), today.getMonth() + 1, day);
          }
        }
        if (dt.getTime() <= horizonEnd.getTime()) {
          events.push({
            type: 'subscription',
            title:
              sub.billingCycle === 'yearly'
                ? tt('cashflow.evYearlySub', { name: sub.name })
                : tt('cashflow.evSub', { name: sub.name }),
            amountTry: Number(sub.amountTry) || 0,
            date: dt,
            dateLabel: formatShortDateTr(dt),
            weekdayLabel: formatWeekdayShortTr(dt),
            daysLeft: diffDays(today, dt),
          });
        }
      });

    // 3. Aktif ve henüz ödenmemiş Sabit Gider & Taksitler (modül açıksa)
    if (state.modules && state.modules.installments) {
      (state.installments || [])
        .filter((i) => i.active && i.paymentStatus !== 'paid' && (i.type === 'fixed' || (Number(i.remainingMonths) || 0) > 0))
        .forEach((inst) => {
          const day = Math.min(31, Math.max(1, Number(inst.dueDay) || 1));
          let dt = clampMonthDate(today.getFullYear(), today.getMonth(), day);
          if (dt.getTime() < today.getTime()) {
            dt = clampMonthDate(today.getFullYear(), today.getMonth() + 1, day);
          }
          if (dt.getTime() <= horizonEnd.getTime()) {
            events.push({
              type: 'installment',
              title:
                inst.type === 'installment'
                  ? tt('cashflow.evInstallment', { title: inst.title })
                  : tt('cashflow.evFixed', { title: inst.title }),
              amountTry: Number(inst.monthlyAmountTry) || 0,
              date: dt,
              dateLabel: formatShortDateTr(dt),
              weekdayLabel: formatWeekdayShortTr(dt),
              daysLeft: diffDays(today, dt),
            });
          }
        });
    }

    // 4. Aktif borcu olan Kredi Kartları — yaklaşan Son Ödeme Günü tek kalem (kesilmiş ekstre varsa yalnızca kesilmiş tutar)
    (state.accounts || [])
      .filter((a) => a.type === 'credit_card' && (Number(a.debtTry) || 0) > 0)
      .forEach((card) => {
        const billed = Math.min(Number(card.debtTry) || 0, Math.max(0, Number(card.billedDebtTry) || 0));
        const dueAmt = billed > 0 ? billed : Number(card.debtTry) || 0;
        const day = Math.min(31, Math.max(1, Number(card.dueDay) || 11));
        let dt = clampMonthDate(today.getFullYear(), today.getMonth(), day);
        if (dt.getTime() < today.getTime()) {
          dt = clampMonthDate(today.getFullYear(), today.getMonth() + 1, day);
        }
        if (dt.getTime() <= horizonEnd.getTime()) {
          events.push({
            type: 'credit_card',
            title:
              billed > 0
                ? tt('cashflow.evCardBilledDue', { name: card.name })
                : tt('cashflow.evCardDue', { name: card.name }),
            amountTry: dueAmt,
            date: dt,
            dateLabel: formatShortDateTr(dt),
            weekdayLabel: formatWeekdayShortTr(dt),
            daysLeft: diffDays(today, dt),
          });
        }
      });

    // Tarihe göre sırala (aynı günde gelirler önce işlensin)
    events.sort((a, b) => {
      const diff = a.date.getTime() - b.date.getTime();
      if (diff !== 0) return diff;
      return a.type === 'income' ? -1 : 1;
    });

    // Nakit boşluğu / sıkışma + Nakit Dip Noktası Radarı simülasyonu
    const incomeTotals = getIncomeStatusTotals(state);
    const payBreak = App.Store.getPaymentBreakdown();
    const startingCashTry = payBreak.cashOnHandTry;
    let runningCashTry = startingCashTry;
    let cashGapWarning = null;

    // Nakit Dip Noktası (Dönem içinde bakiyenin en düşük seviyeye indiği gün)
    let cashDipPoint = {
      minBalanceTry: startingCashTry,
      date: today,
      dateLabel: formatShortDateTr(today),
      weekdayLabel: formatWeekdayShortTr(today),
      daysLeft: 0,
      triggerTitle: tt('cashflow.todayBalance'),
    };

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'income') {
        if (ev.status === 'expected' || ev.daysLeft > 0) {
          runningCashTry += ev.amountTry;
        }
      } else {
        runningCashTry -= ev.amountTry;
        if (runningCashTry < cashDipPoint.minBalanceTry) {
          cashDipPoint = {
            minBalanceTry: runningCashTry,
            date: ev.date,
            dateLabel: ev.dateLabel,
            weekdayLabel: ev.weekdayLabel,
            daysLeft: ev.daysLeft,
            triggerTitle: ev.title,
          };
        }
        if (runningCashTry < 0 && !cashGapWarning) {
          const nextInc = events.slice(i + 1).find((x) => x.type === 'income');
          cashGapWarning = {
            riskDateLabel: ev.dateLabel,
            triggerTitle: ev.title,
            shortfallTry: Math.abs(runningCashTry),
            nextIncomeDateLabel: nextInc ? nextInc.dateLabel : null,
            nextIncomeTitle: nextInc ? nextInc.title : null,
          };
        }
      }
      ev.runningCashAfterTry = runningCashTry;
    }

    const bufferBal = Number(state.buffer && state.buffer.balanceTry) || 0;
    const isDipNegative = cashDipPoint.minBalanceTry < 0;
    const isDipLow =
      !isDipNegative &&
      incomeTotals.receivedTry > 0 &&
      cashDipPoint.minBalanceTry < incomeTotals.receivedTry * 0.15;

    cashDipPoint.isNegative = isDipNegative;
    cashDipPoint.isLow = isDipLow;
    cashDipPoint.status = isDipNegative ? 'danger' : isDipLow ? 'warning' : 'good';
    cashDipPoint.adviceText = isDipNegative
      ? bufferBal > 0
        ? tt('cashflow.dipAdviceNegBuffer', {
            amount: App.Utils.formatMoney(Math.min(Math.abs(cashDipPoint.minBalanceTry), bufferBal), state),
          })
        : tt('cashflow.dipAdviceNegNoBuffer')
      : isDipLow
      ? tt('cashflow.dipAdviceLow')
      : tt('cashflow.dipAdviceSafe');

    return {
      events,
      cashGapWarning,
      cashDipPoint,
      startingCashTry,
    };
  }

  // Kredi kartı hesap kesim ve son ödeme gününe kalan gün hesabı
  function getCreditCardCycleInfo(card, refToday) {
    const today = startOfDay(refToday || new Date());
    const stmtDay = Math.min(31, Math.max(1, Number(card && card.statementDay) || 1));
    const dueDay = Math.min(31, Math.max(1, Number(card && card.dueDay) || 11));

    let nextStmt = clampMonthDate(today.getFullYear(), today.getMonth(), stmtDay);
    if (nextStmt.getTime() < today.getTime()) {
      nextStmt = clampMonthDate(today.getFullYear(), today.getMonth() + 1, stmtDay);
    }
    let nextDue = clampMonthDate(today.getFullYear(), today.getMonth(), dueDay);
    if (nextDue.getTime() < today.getTime()) {
      nextDue = clampMonthDate(today.getFullYear(), today.getMonth() + 1, dueDay);
    }

    return {
      statementDay: stmtDay,
      dueDay,
      nextStatementDate: nextStmt,
      statementDateLabel: formatShortDateTr(nextStmt),
      daysToStatement: diffDays(today, nextStmt),
      nextDueDate: nextDue,
      dueDateLabel: formatShortDateTr(nextDue),
      dueWeekdayLabel: formatWeekdayShortTr(nextDue),
      daysToDue: diffDays(today, nextDue),
    };
  }

  App.Cashflow = {
    FREQUENCY_LABELS,
    WEEKEND_RULE_LABELS,
    applyWeekendRule,
    getEffectiveItemAmountTry,
    getMonthlyNormalizedTry,
    getNextIncomeOccurrence,
    getActiveIncomeEntries,
    getIncomeStatusTotals,
    getNextIncomingPayment,
    getDueExpectedIncomes,
    getCreditCardCycleInfo,
    buildCashflowTimeline,
  };
})(window);
