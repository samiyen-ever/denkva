/* ==========================================================================
   MaaşAkışı - Faz 2: Tıklanabilir Mini Takvim (Gelir, Ödeme & Gecikenler)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  let viewYear = null;
  let viewMonthIdx = null;
  let selectedDayNum = new Date().getDate();

  function collectMonthDayMap(state, year, monthIdx, todayStart) {
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const map = {};
    for (let d = 1; d <= daysInMonth; d++) map[d] = [];

    function push(dayNum, item) {
      const safe = Math.min(daysInMonth, Math.max(1, dayNum));
      map[safe].push(item);
    }

    function isBeforeToday(dayNum) {
      return new Date(year, monthIdx, dayNum) < todayStart;
    }

    const CF = App.Cashflow;

    // 1. Gelirler (hafta sonu kuralıyla komşu aya kayanlar dahil)
    const entries = CF ? CF.getActiveIncomeEntries(state) : [];
    entries.forEach((inc) => {
      const amt = CF ? CF.getEffectiveItemAmountTry(inc) : Number(inc.amountTry) || 0;
      if (amt <= 0) return;

      const hits = [];
      if (inc.frequency === 'monthly') {
        [-1, 0, 1].forEach((delta) => {
          const cand = new Date(year, monthIdx + delta, 1);
          const cYear = cand.getFullYear();
          const cMonth = cand.getMonth();
          const cDays = new Date(cYear, cMonth + 1, 0).getDate();
          const raw = new Date(cYear, cMonth, Math.min(cDays, inc.dayOfMonth || 15));
          const adj = CF ? CF.applyWeekendRule(raw, inc.weekendRule) : raw;
          if (adj.getFullYear() === year && adj.getMonth() === monthIdx) {
            hits.push({ day: adj.getDate(), shifted: delta !== 0 });
          }
        });
      } else if (inc.anchorDate) {
        const p = String(inc.anchorDate).split('-');
        if (p.length === 3) {
          const aYear = Number(p[0]);
          const aMonth = Number(p[1]) - 1;
          const aDay = Number(p[2]);
          if (inc.frequency === 'yearly') {
            [-1, 0, 1].forEach((yDelta) => {
              const candYear = year + yDelta;
              const cDays = new Date(candYear, aMonth + 1, 0).getDate();
              const raw = new Date(candYear, aMonth, Math.min(cDays, aDay));
              const adj = CF ? CF.applyWeekendRule(raw, inc.weekendRule) : raw;
              if (adj.getFullYear() === year && adj.getMonth() === monthIdx) {
                hits.push({ day: adj.getDate(), shifted: adj.getMonth() !== aMonth });
              }
            });
          } else {
            const raw = new Date(aYear, aMonth, aDay);
            const adj = CF ? CF.applyWeekendRule(raw, inc.weekendRule) : raw;
            if (adj.getFullYear() === year && adj.getMonth() === monthIdx) {
              hits.push({ day: adj.getDate(), shifted: adj.getMonth() !== aMonth });
            }
          }
        }
      }

      hits.forEach((h) => {
        const isPending = inc.status === 'expected';
        const isOverdue = isPending && isBeforeToday(h.day);
        push(h.day, {
          kind: 'income',
          title: inc.title + (h.shifted ? ' (' + tt('mcal.weekendShift') + ')' : ''),
          amountTry: amt,
          statusLabel: isOverdue ? tt('overview.overdue') : isPending ? tt('common.expected') : tt('common.received'),
          isPending,
          isOverdue,
        });
      });
    });

    // 2. Harcamalar (bu aya ait olanlar)
    (state.expenses || []).forEach((exp) => {
      if (!exp.date) return;
      const p = String(exp.date).split('-');
      if (p.length !== 3) return;
      if (Number(p[0]) === year && Number(p[1]) - 1 === monthIdx) {
        const dNum = Number(p[2]);
        const isPending = exp.status === 'upcoming';
        const isOverdue = isPending && isBeforeToday(dNum);
        push(dNum, {
          kind: 'expense',
          title: exp.title,
          amountTry: Number(exp.amountTry) || 0,
          statusLabel: isOverdue ? tt('overview.overdue') : isPending ? tt('common.upcoming') : tt('common.paid'),
          isPending,
          isOverdue,
        });
      }
    });

    // 3. Aktif Abonelikler (aylık veya bu aya denk gelen yıllık)
    (state.subscriptions || [])
      .filter((s) => s.active && (Number(s.amountTry) || 0) > 0)
      .forEach((sub) => {
        if (sub.billingCycle === 'yearly' && Number(sub.renewalMonth) - 1 !== monthIdx) return;
        const dNum = Math.min(daysInMonth, Math.max(1, Number(sub.renewalDay) || 1));
        const isPending = sub.paymentStatus !== 'paid';
        const isOverdue = isPending && isBeforeToday(dNum);
        push(dNum, {
          kind: 'payment',
          title: sub.name + (sub.billingCycle === 'yearly' ? ' (' + tt('subs.cycleYearly') + ')' : ' (' + tt('mcal.subTag') + ')'),
          amountTry: Number(sub.amountTry) || 0,
          statusLabel: isOverdue ? tt('overview.overdue') : isPending ? tt('common.upcoming') : tt('common.paid'),
          isPending,
          isOverdue,
        });
      });

    // 4. Aktif Sabit Gider & Taksitler
    if (state.modules && state.modules.installments) {
      (state.installments || [])
        .filter((i) => i.active && (i.type === 'fixed' || (Number(i.remainingMonths) || 0) > 0))
        .forEach((inst) => {
          const dNum = Math.min(daysInMonth, Math.max(1, Number(inst.dueDay) || 1));
          const isPending = inst.paymentStatus !== 'paid';
          const isOverdue = isPending && isBeforeToday(dNum);
          push(dNum, {
            kind: 'payment',
            title: inst.title + (inst.type === 'installment' ? ' (' + tt('mcal.installmentTag') + ')' : ' (' + tt('mcal.fixedTag') + ')'),
            amountTry: Number(inst.monthlyAmountTry) || 0,
            statusLabel: isOverdue ? tt('overview.overdue') : isPending ? tt('common.upcoming') : tt('common.paid'),
            isPending,
            isOverdue,
          });
        });
    }

    // 5. Aktif borcu olan Kredi Kartları — Son Ödeme Günü
    (state.accounts || [])
      .filter((a) => a.type === 'credit_card' && (Number(a.debtTry) || 0) > 0)
      .forEach((card) => {
        const dNum = Math.min(daysInMonth, Math.max(1, Number(card.dueDay) || 11));
        const isOverdue = isBeforeToday(dNum);
        push(dNum, {
          kind: 'payment',
          title: '💳 ' + tt('mcal.cardDueTitle', { name: card.name }),
          amountTry: Number(card.debtTry) || 0,
          statusLabel: isOverdue ? tt('overview.overdue') : tt('mcal.dueTag'),
          isPending: true,
          isOverdue,
        });
      });

    return { map, daysInMonth };
  }

  function renderMiniCalendar(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const intlLoc = App.I18n ? App.I18n.getIntlLocale() : 'tr-TR';
    const now = new Date();
    const todayYear = now.getFullYear();
    const todayMonth = now.getMonth();
    const todayDay = now.getDate();
    const todayStart = new Date(todayYear, todayMonth, todayDay);

    if (viewYear === null || viewMonthIdx === null) {
      viewYear = todayYear;
      viewMonthIdx = todayMonth;
    }

    const year = viewYear;
    const monthIdx = viewMonthIdx;
    const isCurrentMonth = year === todayYear && monthIdx === todayMonth;

    const monthTitle = new Intl.DateTimeFormat(intlLoc, {
      month: 'long',
      year: 'numeric',
    }).format(new Date(year, monthIdx, 1));

    const { map, daysInMonth } = collectMonthDayMap(state, year, monthIdx, todayStart);
    if (selectedDayNum > daysInMonth) selectedDayNum = daysInMonth;
    if (selectedDayNum < 1) selectedDayNum = 1;

    // Pazartesi başlangıçlı boşluk hesabı
    const firstDow = new Date(year, monthIdx, 1).getDay(); // 0=Paz..6=Cmt
    const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;

    let cellsHtml = '';
    for (let b = 0; b < leadingBlanks; b++) {
      cellsHtml += '<span class="mcal-blank"></span>';
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const items = map[d] || [];
      const hasInc = items.some((x) => x.kind === 'income');
      const hasPay = items.some((x) => x.kind !== 'income');
      const hasOverdue = items.some((x) => x.isOverdue);
      const isToday = isCurrentMonth && d === todayDay;
      const isSelected = d === selectedDayNum;

      cellsHtml += `
        <button
          type="button"
          class="mcal-day ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${hasOverdue ? 'overdue' : ''}"
          data-mcal-day="${d}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
        >
          <span>${d}</span>
          <span class="mcal-dots">
            ${hasInc ? '<i class="mcal-dot inc"></i>' : ''}
            ${hasPay ? '<i class="mcal-dot pay"></i>' : ''}
            ${hasOverdue ? '<i class="mcal-dot warn"></i>' : ''}
          </span>
        </button>
      `;
    }

    const selItems = map[selectedDayNum] || [];
    const selDetailsHtml =
      selItems.length === 0
        ? `<div class="hint-text" style="padding:6px 0;">${escapeHtml(tt('mcal.emptyDay', { day: selectedDayNum, month: monthTitle }))}</div>`
        : `<div class="list-stack" style="margin-top:6px;">
            ${selItems
              .map(
                (it) => `
              <div class="list-item" style="padding:8px 10px;">
                <div>
                  <div class="item-title" style="font-size:0.84rem;">
                    <span>${escapeHtml(it.title)}</span>
                    <span class="sub-badge ${it.isOverdue ? 'urgent' : it.isPending ? 'soon' : ''}">${escapeHtml(it.statusLabel)}</span>
                  </div>
                </div>
                <strong class="item-amount ${it.kind === 'income' ? 'income' : 'expense'}" style="font-size:0.86rem;">
                  ${it.kind === 'income' ? '+' : '-'}${formatMoney(it.amountTry, state)}
                </strong>
              </div>
            `
              )
              .join('')}
          </div>`;

    container.innerHTML = `
      <div class="mcal-header">
        <div class="mcal-nav">
          <button type="button" class="mcal-nav-btn" data-mcal-nav="-1" aria-label="${escapeHtml(tt('mcal.prevMonth'))}" title="${escapeHtml(tt('mcal.prevMonth'))}">‹</button>
          <strong class="mcal-month-title">${escapeHtml(monthTitle)}</strong>
          <button type="button" class="mcal-nav-btn" data-mcal-nav="1" aria-label="${escapeHtml(tt('mcal.nextMonth'))}" title="${escapeHtml(tt('mcal.nextMonth'))}">›</button>
          ${
            !isCurrentMonth || selectedDayNum !== todayDay
              ? `<button type="button" class="mcal-today-btn" data-mcal-today="1" title="${escapeHtml(tt('mcal.goTodayTitle'))}">${escapeHtml(tt('common.today'))}</button>`
              : ''
          }
        </div>
        <div class="mcal-legend">
          <span><i class="mcal-dot inc"></i> ${escapeHtml(tt('mcal.legendIncome'))}</span>
          <span><i class="mcal-dot pay"></i> ${escapeHtml(tt('mcal.legendPayment'))}</span>
          <span><i class="mcal-dot warn"></i> ${escapeHtml(tt('mcal.legendOverdue'))}</span>
        </div>
      </div>

      <div class="mcal-weekdays">
        <span>${escapeHtml(tt('mcal.wdMon'))}</span><span>${escapeHtml(tt('mcal.wdTue'))}</span><span>${escapeHtml(tt('mcal.wdWed'))}</span><span>${escapeHtml(tt('mcal.wdThu'))}</span><span>${escapeHtml(tt('mcal.wdFri'))}</span><span>${escapeHtml(tt('mcal.wdSat'))}</span><span>${escapeHtml(tt('mcal.wdSun'))}</span>
      </div>
      <div class="mcal-grid">${cellsHtml}</div>

      <div class="mcal-detail-box">
        <div style="font-size:0.8rem; font-weight:700; color:var(--text-secondary);">
          ${escapeHtml(tt('mcal.dayDetailHeader', { day: selectedDayNum, month: monthTitle, count: selItems.length }))}
        </div>
        ${selDetailsHtml}
      </div>
    `;

    container.querySelectorAll('[data-mcal-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.mcalNav) || 0;
        const next = new Date(viewYear, viewMonthIdx + delta, 1);
        viewYear = next.getFullYear();
        viewMonthIdx = next.getMonth();
        const nextDays = new Date(viewYear, viewMonthIdx + 1, 0).getDate();
        selectedDayNum =
          viewYear === todayYear && viewMonthIdx === todayMonth
            ? todayDay
            : Math.min(selectedDayNum, nextDays);
        renderMiniCalendar(container);
      });
    });

    const todayBtn = container.querySelector('[data-mcal-today]');
    if (todayBtn) {
      todayBtn.addEventListener('click', () => {
        viewYear = todayYear;
        viewMonthIdx = todayMonth;
        selectedDayNum = todayDay;
        renderMiniCalendar(container);
      });
    }

    container.querySelectorAll('[data-mcal-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDayNum = Number(btn.dataset.mcalDay);
        renderMiniCalendar(container);
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.MiniCalendar = { renderMiniCalendar };
})(window);
