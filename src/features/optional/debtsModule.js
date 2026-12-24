/* ==========================================================================
   MaaşAkışı - Opsiyonel Aktif Borçlar & Borç Kırma Motoru (Kartopu vs. Çığ)
   Kayıt yokken tek satır/kompakt durur; borç varsa strateji + AI'a yansır.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function getDebtTypeLabel(type) {
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    if (type === 'credit_card') return tt('debts.typeCard');
    if (type === 'loan') return tt('debts.typeLoan');
    if (type === 'personal') return tt('debts.typePersonal');
    return tt('debts.typeDefault');
  }

  let strategyStripOpen = false;
  let extraMonthlyDisplay = '';

  // Tek strateji için ay-ay borç kırma simülasyonu (tavan: 240 ay)
  function simulateStrategy(activeDebts, extraTry, mode) {
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const items = activeDebts.map((d) => ({
      id: d.id,
      title: d.title || tt('debts.typeDefault'),
      balance: Math.max(0, Number(d.remainingTry) || 0),
      minPay: Math.max(0, Number(d.monthlyPlannedTry) || 0),
      rate: Math.max(0, Number(d.monthlyInterestPct) || 0) / 100,
    }));

    const totalBaseMin = items.reduce((s, x) => s + x.minPay, 0);
    const extra = Math.max(0, Number(extraTry) || 0);
    const totalBudget = mode === 'baseline' ? totalBaseMin : totalBaseMin + extra;

    if (items.length === 0 || totalBudget <= 0) {
      return {
        solvable: false,
        months: null,
        totalInterestTry: 0,
        payoffOrder: [],
        freedMonthlyTry: totalBaseMin,
      };
    }

    const hasAnyInterest = items.some((x) => x.rate > 0);
    const payoffOrder = [];
    let totalInterestTry = 0;
    let month = 0;
    const MAX_MONTHS = 240;

    while (month < MAX_MONTHS && items.some((x) => x.balance > 0.01)) {
      month++;
      // 1. Aylık faiz işle
      items.forEach((x) => {
        if (x.balance > 0.01 && x.rate > 0) {
          const interest = x.balance * x.rate;
          x.balance += interest;
          totalInterestTry += interest;
        }
      });

      // 2. Planlanan asgari/aylık ödemeleri düş
      let paidThisMonth = 0;
      items.forEach((x) => {
        if (x.balance <= 0.01) return;
        const pay = Math.min(x.balance, x.minPay);
        x.balance -= pay;
        paidThisMonth += pay;
        if (x.balance <= 0.01) {
          x.balance = 0;
          if (!payoffOrder.some((p) => p.id === x.id)) {
            payoffOrder.push({ id: x.id, title: x.title, month });
          }
        }
      });

      // 3. Kartopu / Çığ: boşalan ödeme + ekstra tutarı öncelikli borca aktar
      if (mode !== 'baseline') {
        let pool = Math.max(0, totalBudget - paidThisMonth);
        while (pool > 0.01) {
          const alive = items.filter((x) => x.balance > 0.01);
          if (alive.length === 0) break;

          if (mode === 'snowball') {
            alive.sort((a, b) => a.balance - b.balance);
          } else {
            // Çığ: faiz varsa en yüksek faizli, yoksa en yüksek aylık yüklü borç
            alive.sort((a, b) => {
              if (hasAnyInterest && b.rate !== a.rate) return b.rate - a.rate;
              if (b.minPay !== a.minPay) return b.minPay - a.minPay;
              return b.balance - a.balance;
            });
          }

          const target = alive[0];
          const addPay = Math.min(target.balance, pool);
          target.balance -= addPay;
          pool -= addPay;
          if (target.balance <= 0.01) {
            target.balance = 0;
            if (!payoffOrder.some((p) => p.id === target.id)) {
              payoffOrder.push({ id: target.id, title: target.title, month });
            }
          }
        }
      }
    }

    const cleared = !items.some((x) => x.balance > 0.01);
    return {
      solvable: cleared,
      capped: !cleared,
      months: month,
      totalInterestTry: Math.round(totalInterestTry * 100) / 100,
      payoffOrder,
      freedMonthlyTry: totalBaseMin,
    };
  }

  function computeDebtStrategies(debtsList, extraTry) {
    const active = (Array.isArray(debtsList) ? debtsList : []).filter((d) => (Number(d.remainingTry) || 0) > 0);
    if (active.length === 0) return null;

    const baseline = simulateStrategy(active, 0, 'baseline');
    const snowball = simulateStrategy(active, extraTry, 'snowball');
    const avalanche = simulateStrategy(active, extraTry, 'avalanche');
    const hasInterest = active.some((d) => (Number(d.monthlyInterestPct) || 0) > 0);

    const savedSnowball =
      baseline.solvable && snowball.solvable ? Math.max(0, baseline.months - snowball.months) : 0;
    const savedAvalanche =
      baseline.solvable && avalanche.solvable ? Math.max(0, baseline.months - avalanche.months) : 0;

    return {
      activeCount: active.length,
      hasInterest,
      freedMonthlyTry: baseline.freedMonthlyTry,
      baseline,
      snowball: { ...snowball, monthsSaved: savedSnowball },
      avalanche: { ...avalanche, monthsSaved: savedAvalanche },
    };
  }

  function openDebtModal(state, existingDebt) {
    const { escapeHtml, fromTry, toTry } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = curr.code === 'TRY' ? tt('appShell.currTRY') : curr.label;
    const isEdit = Boolean(existingDebt);
    const remDisp = isEdit ? Math.round(fromTry(existingDebt.remainingTry, state.currency, state.rates) * 100) / 100 : '';
    const monDisp = isEdit && existingDebt.monthlyPlannedTry > 0
      ? Math.round(fromTry(existingDebt.monthlyPlannedTry, state.currency, state.rates) * 100) / 100
      : '';
    const rateVal = isEdit && existingDebt.monthlyInterestPct > 0 ? existingDebt.monthlyInterestPct : '';

    const html = `
      <form id="debt-modal-form" class="form-grid">
        <div class="form-grid cols-2">
          <div class="field">
            <label for="debt-title">${escapeHtml(tt('debts.nameLabel'))}</label>
            <input id="debt-title" class="input" type="text" required value="${isEdit ? escapeHtml(existingDebt.title) : ''}" placeholder="${escapeHtml(tt('debts.namePlaceholder'))}" />
          </div>
          <div class="field">
            <label for="debt-type">${escapeHtml(tt('debts.typeLabel'))}</label>
            <select id="debt-type" class="select">
              <option value="credit_card" ${!isEdit || existingDebt.debtType === 'credit_card' ? 'selected' : ''}>${escapeHtml(tt('debts.typeCard'))}</option>
              <option value="loan" ${isEdit && existingDebt.debtType === 'loan' ? 'selected' : ''}>${escapeHtml(tt('debts.typeLoan'))}</option>
              <option value="personal" ${isEdit && existingDebt.debtType === 'personal' ? 'selected' : ''}>${escapeHtml(tt('debts.typePersonal'))}</option>
            </select>
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="debt-remaining">${escapeHtml(tt('debts.remainingLabel', { curr: currDisp }))}</label>
            <input id="debt-remaining" class="input" type="number" min="0" step="any" required value="${remDisp}" placeholder="${escapeHtml(tt('debts.remainingPlaceholder'))}" />
          </div>
          <div class="field">
            <label for="debt-monthly">${escapeHtml(tt('debts.monthlyLabel', { curr: currDisp }))}</label>
            <input id="debt-monthly" class="input" type="number" min="0" step="any" value="${monDisp}" placeholder="${escapeHtml(tt('debts.monthlyPlaceholder'))}" />
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="debt-interest">${escapeHtml(tt('debts.interestLabel'))}</label>
            <input id="debt-interest" class="input" type="number" min="0" max="100" step="0.01" value="${rateVal}" placeholder="${escapeHtml(tt('debts.interestPlaceholder'))}" />
          </div>
          <div class="field">
            <label for="debt-due-day">${escapeHtml(tt('debts.dueDayLabel'))}</label>
            <input id="debt-due-day" class="input" type="number" min="1" max="31" value="${isEdit && existingDebt.dueDay ? existingDebt.dueDay : ''}" placeholder="${escapeHtml(tt('debts.dueDayPlaceholder'))}" />
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" id="debt-cancel-btn" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(isEdit ? tt('common.update') : tt('debts.submitAdd'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(isEdit ? tt('debts.modalEdit') : tt('debts.modalAdd'), html, (root, close) => {
      root.querySelector('#debt-cancel-btn').addEventListener('click', close);
      root.querySelector('#debt-modal-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const title = root.querySelector('#debt-title').value.trim();
        const debtType = root.querySelector('#debt-type').value;
        const remVal = parseFloat(root.querySelector('#debt-remaining').value);
        const monVal = parseFloat(root.querySelector('#debt-monthly').value) || 0;
        const intVal = parseFloat(root.querySelector('#debt-interest').value) || 0;
        const dueDayRaw = root.querySelector('#debt-due-day').value;
        const dueDay = dueDayRaw ? parseInt(dueDayRaw, 10) : null;

        if (!title || (!isEdit && !(remVal > 0))) return;
        const latest = App.Store.getState();
        const payload = {
          title,
          debtType,
          remainingTry: toTry(Math.max(0, remVal || 0), latest.currency, latest.rates),
          monthlyPlannedTry: monVal > 0 ? toTry(monVal, latest.currency, latest.rates) : 0,
          monthlyInterestPct: Math.max(0, Math.min(100, intVal)),
          dueDay,
        };
        if (isEdit) {
          App.Store.updateDebt(existingDebt.id, payload);
          App.UI.showToast(tt('debts.updatedToast'));
        } else {
          App.Store.addDebt(payload);
          App.UI.showToast(tt('debts.addedToast'));
        }
        close();
      });
    });
  }

  function openPayDebtModal(debt, state) {
    const { escapeHtml, formatMoney, fromTry, toTry } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = curr.code === 'TRY' ? tt('appShell.currTRY') : curr.label;
    const suggestedTry =
      (Number(debt.monthlyPlannedTry) || 0) > 0
        ? Math.min(Number(debt.remainingTry) || 0, Number(debt.monthlyPlannedTry))
        : Number(debt.remainingTry) || 0;
    const suggestedDisp = Math.round(fromTry(suggestedTry, state.currency, state.rates) * 100) / 100;

    const html = `
      <form id="debt-pay-form" class="form-grid">
        <div class="hint-text">
          <strong>${escapeHtml(debt.title)}</strong> · ${escapeHtml(tt('debts.payRemainingPrefix'))} <strong>${formatMoney(debt.remainingTry, state)}</strong>
        </div>
        <div class="field">
          <label for="debt-pay-amount">${escapeHtml(tt('debts.payAmountLabel', { curr: currDisp }))}</label>
          <input id="debt-pay-amount" class="input" type="number" min="0.01" step="any" required value="${suggestedDisp > 0 ? suggestedDisp : ''}" />
        </div>
        <div class="modal-actions">
          <button type="button" id="debt-pay-cancel" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(tt('debts.paySubmit'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(tt('debts.payModalTitle'), html, (root, close) => {
      const inp = root.querySelector('#debt-pay-amount');
      if (inp) setTimeout(() => inp.select(), 50);
      root.querySelector('#debt-pay-cancel').addEventListener('click', close);
      root.querySelector('#debt-pay-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const val = parseFloat(inp.value);
        if (!(val > 0)) return;
        const latest = App.Store.getState();
        App.Store.payDebt(debt.id, toTry(val, latest.currency, latest.rates));
        App.UI.showToast(tt('debts.paidToast'));
        close();
      });
    });
  }

  function buildStrategyCardsHtml(debts, state, extraTry) {
    const { escapeHtml, formatMoney } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const res = computeDebtStrategies(debts, extraTry);
    if (!res) return '';

    if (!res.snowball.solvable && !res.avalanche.solvable) {
      return `<div class="hint-text" style="padding:6px 0;">
        ${escapeHtml(tt('debts.stratNeedInput'))}
      </div>`;
    }

    function renderCard(title, techTag, subtitle, roleBadge, data, earlyBadgeClass) {
      const monthsText = data.solvable ? tt('debts.monthsVal', { n: data.months }) : tt('debts.monthsCap');
      const earlyBadge =
        data.monthsSaved > 0
          ? `<span class="sub-badge ${earlyBadgeClass}">${escapeHtml(tt('debts.monthsEarly', { n: data.monthsSaved }))}</span>`
          : '';
      const orderText = data.payoffOrder
        .slice(0, 4)
        .map((p, idx) => `${idx + 1}. ${escapeHtml(p.title)} (${escapeHtml(tt('debts.nthMonth', { n: p.month }))})`)
        .join(' → ');
      const interestLine =
        res.hasInterest && data.totalInterestTry > 0
          ? `<div class="item-meta">${escapeHtml(tt('debts.estInterestLabel'))} <strong>${formatMoney(data.totalInterestTry, state)}</strong></div>`
          : '';

      return `
        <div class="debt-strat-card">
          <div class="debt-strat-head">
            <div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <strong>${escapeHtml(title)}</strong>
                <span class="debt-tech-tag">${escapeHtml(techTag)}</span>
              </div>
              <div class="item-meta" style="margin-top:2px;">${escapeHtml(subtitle)}</div>
            </div>
            <div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:flex-end;">
              <span class="sub-badge">${escapeHtml(roleBadge)}</span>
              ${earlyBadge}
            </div>
          </div>
          <div class="debt-strat-kpi">${escapeHtml(monthsText)}</div>
          <div class="item-meta">${escapeHtml(tt('debts.payoffOrderLabel'))} <strong>${orderText || '—'}</strong></div>
          ${interestLine}
          <div class="debt-strat-freed">
            ${escapeHtml(tt('debts.freedCashLabel'))} <strong>+${formatMoney(data.freedMonthlyTry, state)}${escapeHtml(tt('common.perMonth'))}</strong>
          </div>
        </div>
      `;
    }

    return `
      <div class="debt-strat-guide">${escapeHtml(tt('debts.stratGuide'))}</div>
      <div class="debt-strat-grid">
        ${renderCard(
          tt('debts.snowballTitle'),
          tt('debts.snowballTag'),
          tt('debts.snowballSub'),
          tt('debts.snowballRole'),
          res.snowball,
          'soon'
        )}
        ${renderCard(
          tt('debts.avalancheTitle'),
          tt('debts.avalancheTag'),
          tt('debts.avalancheSub'),
          tt('debts.avalancheRole'),
          res.avalanche,
          ''
        )}
      </div>
    `;
  }

  function renderDebtsModule(container) {
    if (!container) return;
    const snap = App.Hub.getSnapshot();
    const state = snap.state;
    const summary = snap.debtsSummary || { count: 0, activeCount: 0, totalRemainingTry: 0, monthlyPlannedTry: 0, estimatedMonths: null };
    const debts = Array.isArray(state.debts) ? state.debts : [];
    const { escapeHtml, formatMoney, toTry } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;

    // Borcu olmayan kullanıcıyı yormayan kompakt cam boş durum kartı
    if (debts.length === 0) {
      container.innerHTML = App.UI.renderEmptyState({
        iconName: 'credit-card',
        title: tt('debts.emptyTitle'),
        desc: tt('debts.emptyDesc'),
        actionId: 'btn-add-debt',
        actionLabel: tt('debts.emptyAction'),
        compact: true,
      });
      container.querySelector('#btn-add-debt').addEventListener('click', () => {
        openDebtModal(App.Store.getState(), null);
      });
      return;
    }

    const summaryBarHtml =
      summary.activeCount > 0
        ? `<div class="debts-summary-strip">
            <span>${escapeHtml(tt('debts.sumRemaining'))} <strong>${formatMoney(summary.totalRemainingTry, state)}</strong></span>
            <span>${escapeHtml(tt('debts.sumMonthly'))} <strong>${formatMoney(summary.monthlyPlannedTry, state)}</strong></span>
            ${summary.estimatedMonths ? `<span>${escapeHtml(tt('debts.sumEstEnd'))} <strong>~${escapeHtml(tt('debts.monthsVal', { n: summary.estimatedMonths }))}</strong></span>` : ''}
          </div>`
        : '';

    const rowsHtml = debts
      .map((d) => {
        const rem = Math.max(0, Number(d.remainingTry) || 0);
        const monthly = Math.max(0, Number(d.monthlyPlannedTry) || 0);
        const rate = Number(d.monthlyInterestPct) || 0;
        const isPaidOff = rem <= 0;
        const estMonths = !isPaidOff && monthly > 0 ? Math.ceil(rem / monthly) : null;
        const typeLabel = getDebtTypeLabel(d.debtType);
        const ratePart = rate > 0 ? ` · ${tt('debts.ratePart', { rate })}` : '';
        const duePart = d.dueDay ? ` · ${tt('debts.duePart', { day: d.dueDay })}` : '';
        const estPart = isPaidOff ? ` · ${tt('debts.clearedTag')}` : estMonths ? ` · ~${tt('debts.monthsVal', { n: estMonths })}` : '';

        return `
          <div class="list-item debt-item-row ${isPaidOff ? 'is-cleared' : ''}">
            <div class="debt-item-main">
              <div class="item-title">
                <span>${escapeHtml(d.title)}</span>
                <span class="sub-badge">${escapeHtml(typeLabel)}</span>
              </div>
              <div class="item-meta">
                ${escapeHtml(monthly > 0 ? tt('debts.monthlyItem', { amount: formatMoney(monthly, state) }) : tt('debts.noMonthlyPlan'))}${escapeHtml(ratePart)}${escapeHtml(duePart)}${escapeHtml(estPart)}
              </div>
            </div>
            <div class="list-item-right">
              <strong class="item-amount ${isPaidOff ? 'income' : 'expense'}">${formatMoney(rem, state)}</strong>
              ${
                !isPaidOff
                  ? `<button type="button" class="btn btn-primary btn-sm" data-debt-pay="${d.id}">${escapeHtml(tt('debts.payBtn'))}</button>`
                  : `<span class="sub-badge">${escapeHtml(tt('common.paid'))}</span>`
              }
              <button type="button" class="btn-icon-sm" data-debt-edit="${d.id}" title="${escapeHtml(tt('common.edit'))}" aria-label="${escapeHtml(tt('debts.editAria'))}">
                ${renderIcon('edit', 14)}
              </button>
              <button type="button" class="btn-icon-sm" data-debt-del="${d.id}" title="${escapeHtml(tt('debts.deleteAria'))}" aria-label="${escapeHtml(tt('debts.deleteAria'))}">
                ${renderIcon('trash', 14)}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const extraVal = parseFloat(extraMonthlyDisplay) || 0;
    const extraTry = extraVal > 0 ? toTry(extraVal, state.currency, state.rates) : 0;

    // Yalnızca en az 1 aktif borç varsa açılır/kapanır Borç Kırma Stratejisi şeridi
    const strategyHtml =
      summary.activeCount > 0
        ? `<details class="plan-guide-card debt-strategy-strip" id="debt-strategy-details" ${strategyStripOpen ? 'open' : ''}>
            <summary class="plan-guide-summary" style="padding:10px 12px; font-size:0.84rem;">
              <span>⚡ ${escapeHtml(tt('debts.stratHeader'))}</span>
              <span class="plan-guide-chevron">${escapeHtml(tt('debts.stratCompare'))} ▾</span>
            </summary>
            <div class="plan-guide-body" style="padding:0 12px 12px;">
              <div class="debt-extra-row">
                <label for="debt-extra-input" class="item-meta" style="font-weight:600;">${escapeHtml(tt('debts.extraInputLabel', { sym: curr.symbol }))}</label>
                <input id="debt-extra-input" class="input" type="number" min="0" step="any" value="${escapeHtml(extraMonthlyDisplay)}" placeholder="0" style="height:34px; max-width:140px;" />
              </div>
              <div id="debt-strategy-output">${buildStrategyCardsHtml(debts, state, extraTry)}</div>
            </div>
          </details>`
        : '';

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">${renderIcon('credit-card', 18)} ${escapeHtml(tt('debts.title'))}</h2>
          <p class="card-subtitle">${escapeHtml(tt('debts.subtitle', { count: summary.activeCount }))}</p>
        </div>
        <button type="button" id="btn-add-debt" class="btn btn-secondary btn-sm">
          ${renderIcon('plus', 14)} ${escapeHtml(tt('debts.addBtn'))}
        </button>
      </div>
      ${summaryBarHtml}
      <div class="list-stack" style="margin-top:10px;">${rowsHtml}</div>
      ${strategyHtml}
    `;

    container.querySelector('#btn-add-debt').addEventListener('click', () => {
      openDebtModal(App.Store.getState(), null);
    });

    container.querySelectorAll('[data-debt-pay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = (App.Store.getState().debts || []).find((x) => x.id === btn.dataset.debtPay);
        if (d) openPayDebtModal(d, App.Store.getState());
      });
    });

    container.querySelectorAll('[data-debt-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = (App.Store.getState().debts || []).find((x) => x.id === btn.dataset.debtEdit);
        if (d) openDebtModal(App.Store.getState(), d);
      });
    });

    container.querySelectorAll('[data-debt-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteDebt(btn.dataset.debtDel);
        if (!removed) return;
        App.UI.showToast(tt('debts.deletedToast', { title: removed.item.title }), {
          actionLabel: tt('common.undo'),
          duration: 5000,
          onAction: () => {
            App.Store.restoreDebt(removed.item, removed.index);
            App.UI.showToast(tt('debts.restoredToast'));
          },
        });
      });
    });

    const stratDetails = container.querySelector('#debt-strategy-details');
    if (stratDetails) {
      stratDetails.addEventListener('toggle', () => {
        strategyStripOpen = stratDetails.open;
      });
    }

    const extraInput = container.querySelector('#debt-extra-input');
    const stratOut = container.querySelector('#debt-strategy-output');
    if (extraInput && stratOut) {
      extraInput.addEventListener('input', () => {
        extraMonthlyDisplay = extraInput.value;
        const latest = App.Store.getState();
        const v = parseFloat(extraMonthlyDisplay) || 0;
        const eTry = v > 0 ? toTry(v, latest.currency, latest.rates) : 0;
        stratOut.innerHTML = buildStrategyCardsHtml(latest.debts || [], latest, eTry);
      });
    }
  }

  App.Features = App.Features || {};
  App.Features.DebtsModule = { renderDebtsModule, computeDebtStrategies };
})(window);
