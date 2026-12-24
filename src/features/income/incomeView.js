/* ==========================================================================
   MaaşAkışı - Kapsamlı Gelir Yönetimi, Durum Takibi ve Nakit Akışı Takvimi
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

  function renderIncomeView(container, onNavigateFocus) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, formatInputNumber } = App.Utils;
    const { renderIcon } = App.Icons;
    const CF = App.Cashflow;

    const currencyMeta = App.Defaults.CURRENCIES[state.currency];
    const totals = CF.getIncomeStatusTotals(state);
    const nextIn = CF.getNextIncomingPayment(state);
    const dueList = CF.getDueExpectedIncomes(state);

    const dueBannerHtml =
      dueList.length > 0
        ? `<section class="card due-income-card">
            <div class="card-header" style="margin-bottom:10px;">
              <div>
                <h3 class="card-title" style="font-size:0.96rem; color:var(--warning);">${escapeHtml(tt('income.dueTitle'))}</h3>
                <p class="card-subtitle">${escapeHtml(tt('income.dueSub'))}</p>
              </div>
            </div>
            <div class="list-stack">
              ${dueList
                .map(
                  (d) => `
                <div class="list-item" style="flex-wrap:wrap;">
                  <div>
                    <div class="item-title">
                      <span>${escapeHtml(d.title)}</span>
                      <span class="sub-badge soon">${escapeHtml(d.daysOverdue === 0 ? tt('income.dueToday') : tt('income.dueOverdue', { days: d.daysOverdue }))}</span>
                    </div>
                    <div class="item-meta">${escapeHtml(tt('income.dueExpectedMeta', { amount: formatMoney(d.amountTry, state), date: d.dateLabel }))}</div>
                  </div>
                  <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary btn-sm" data-due-received="${d.id}">${escapeHtml(tt('income.btnReceived'))}</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-due-postpone="${d.id}">${escapeHtml(tt('income.btnPostpone3'))}</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-due-adjust="${d.id}">${escapeHtml(tt('income.btnAdjust'))}</button>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </section>`
        : '';

    let dayOptions = '';
    for (let d = 1; d <= 31; d++) {
      dayOptions += `<option value="${d}" ${state.payday === d ? 'selected' : ''}>${escapeHtml(tt('income.dayOfMonthOpt', { day: d }))}</option>`;
    }

    const weekendOptionsHtml = (selected) =>
      Object.keys(CF.WEEKEND_RULE_LABELS)
        .map(
          (k) =>
            `<option value="${k}" ${k === selected ? 'selected' : ''}>${escapeHtml(CF.WEEKEND_RULE_LABELS[k])}</option>`
        )
        .join('');

    const nextInTitle = nextIn
      ? nextIn.daysLeft === 0
        ? tt('income.nextInToday')
        : tt('income.nextInDays', { days: nextIn.daysLeft })
      : tt('income.nextInNone');

    const nextInMeta = nextIn
      ? `${nextIn.isVariable ? '~' : ''}${formatMoney(nextIn.amountTry, state)} · ${nextIn.title} (${nextIn.dateLabel})`
      : tt('income.nextInNoneMeta');

    // Tek Gelir (Sade) Görünümü
    const singleStatus = state.singleIncomeStatus || 'received';
    const singleSectionHtml = `
      <form id="single-income-form" class="form-grid" style="margin-top:14px;">
        <div class="form-grid cols-2">
          <div class="field">
            <label for="single-income-input">${escapeHtml(tt('income.singleTotalLabel', { currency: currencyMeta.label }))}</label>
            <input
              id="single-income-input"
              class="input"
              type="number"
              min="0"
              step="any"
              placeholder="${escapeHtml(tt('income.singleAmountPh'))}"
              value="${formatInputNumber(state.singleIncomeTry, state)}"
            />
          </div>
          <div class="field">
            <label for="payday-select">${escapeHtml(tt('income.paydayLabel'))}</label>
            <select id="payday-select" class="select">${dayOptions}</select>
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="single-weekend-rule">${escapeHtml(tt('income.weekendRuleLabel'))}</label>
            <select id="single-weekend-rule" class="select">${weekendOptionsHtml(state.singleWeekendRule || 'none')}</select>
          </div>
          <div class="field">
            <label>${escapeHtml(tt('income.currentStatusLabel'))}</label>
            <div style="display:flex; gap:8px; height:42px; align-items:center;">
              <button
                type="button"
                id="single-status-toggle"
                class="status-toggle-pill ${singleStatus}"
                style="flex:1; height:42px;"
              >
                ${escapeHtml(singleStatus === 'received' ? tt('income.statusReceivedFull') : tt('income.statusExpectedFull'))}
              </button>
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <span class="hint-text">${escapeHtml(tt('income.singleModeHint'))}</span>
          <button type="submit" class="btn btn-primary">${escapeHtml(tt('income.saveIncomeBtn'))}</button>
        </div>
      </form>
    `;

    // Çoklu Gelir Kalemleri Görünümü
    const itemsListHtml =
      state.incomeItems.length === 0
        ? `<div class="empty-state"><strong>${escapeHtml(tt('income.emptyItemsTitle'))}</strong><p>${escapeHtml(tt('income.emptyItemsDesc'))}</p></div>`
        : `<div class="list-stack">
            ${state.incomeItems
              .map((item) => {
                const occ = CF.getNextIncomeOccurrence(item);
                const effTry = CF.getEffectiveItemAmountTry(item);
                const freqLabel = CF.FREQUENCY_LABELS[item.frequency] || CF.FREQUENCY_LABELS.monthly;
                const isVar = item.amountType === 'variable';
                const displayTitle =
                  item.id === 'inc_ana' && item.title === 'Maaş' ? tt('income.defaultSalaryTitle') : item.title;
                const rangeMeta =
                  isVar && (item.minAmountTry > 0 || item.maxAmountTry > 0)
                    ? ` (${formatMoney(item.minAmountTry, state)} – ${formatMoney(item.maxAmountTry, state)})`
                    : '';
                const dateText = occ.isPast
                  ? tt('income.datePassed', { date: occ.dateLabel })
                  : `${occ.dateLabel} ${occ.weekdayLabel}${occ.shifted ? tt('income.dateShifted') : ''}`;

                return `
                  <div class="list-item income-rich-row">
                    <div class="list-item-left">
                      <button
                        type="button"
                        class="btn-icon-sm ${item.isPrimary ? 'star-active' : ''}"
                        data-action="set-primary"
                        data-id="${item.id}"
                        title="${escapeHtml(item.isPrimary ? tt('income.primaryTitle') : tt('income.markPrimaryTitle'))}"
                      >
                        ${renderIcon('star', 17, item.isPrimary ? 'fill="currentColor"' : '')}
                      </button>
                      <div style="min-width:0;">
                        <div class="item-title">
                          <span>${escapeHtml(displayTitle)}</span>
                          <span class="row-date-badge ${occ.isPast && item.status === 'expected' ? 'overdue' : ''}">${escapeHtml(occ.dateLabel)}</span>
                          ${item.isPrimary ? `<span class="pill-tag">${escapeHtml(tt('income.primaryPill'))}</span>` : ''}
                          <span class="sub-badge">${escapeHtml(freqLabel)}</span>
                          ${isVar ? `<span class="sub-badge soon">${escapeHtml(tt('income.variableBadge'))}</span>` : ''}
                        </div>
                        <div class="item-meta">
                          ${escapeHtml(dateText)}${escapeHtml(rangeMeta)}
                        </div>
                      </div>
                    </div>

                    <div class="list-item-right" style="flex-wrap:wrap; justify-content:flex-end;">
                      <button
                        type="button"
                        class="status-toggle-pill sm ${item.status || 'received'}"
                        data-action="toggle-status"
                        data-id="${item.id}"
                        title="${escapeHtml(tt('income.toggleStatusTitle'))}"
                      >
                        ${escapeHtml(item.status === 'expected' ? tt('income.statusExpectedShort') : tt('income.statusReceivedShort'))}
                      </button>
                      <span class="item-amount income">
                        ${isVar ? '~' : ''}${formatMoney(effTry, state)}
                      </span>
                      <button type="button" class="btn-icon-sm" data-action="edit-income" data-id="${item.id}" title="${escapeHtml(tt('common.edit'))}">
                        ${renderIcon('edit', 16)}
                      </button>
                      <button type="button" class="btn-icon-sm danger" data-action="delete-income" data-id="${item.id}" title="${escapeHtml(tt('common.delete'))}">
                        ${renderIcon('trash', 16)}
                      </button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    const itemsSectionHtml = `
      <div style="margin-top:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
          <span class="hint-text">
            ${tt('income.itemsHintHtml')}
          </span>
          <button type="button" id="open-add-income-btn" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 15)} ${escapeHtml(tt('income.addNewBtn'))}
          </button>
        </div>
        ${itemsListHtml}
      </div>
    `;

    const nextIncomeStripHtml = `
      <section class="card income-calendar-link-card">
        <div class="cash-gap-flex">
          <div>
            <div class="item-title" style="font-size:0.9rem;">
              ${renderIcon('calendar', 16)}
              <span>${tt('income.nextStripTitleHtml', { when: escapeHtml(nextInTitle) })}</span>
            </div>
            <div class="item-meta">${escapeHtml(nextInMeta)}</div>
          </div>
          <button type="button" id="income-go-calendar-btn" class="btn btn-secondary btn-sm">
            ${escapeHtml(tt('income.goCalendarBtn'))}
          </button>
        </div>
      </section>
    `;

    container.innerHTML = `
      ${dueBannerHtml}
      <div class="hero-dual-balance" style="margin-top:0;">
        <div class="hero-balance-box primary">
          <span class="hero-balance-label">${escapeHtml(tt('income.boxReceivedTitle'))}</span>
          <strong class="hero-balance-num" style="color:var(--success);">${formatMoney(totals.receivedTry, state)}</strong>
          <span class="hero-balance-sub">${escapeHtml(tt('income.boxReceivedSub'))}</span>
        </div>
        <div class="hero-balance-box secondary">
          <span class="hero-balance-label">${escapeHtml(tt('income.boxExpectedTitle'))}</span>
          <strong class="hero-balance-num" style="color:var(--warning);">${formatMoney(totals.expectedTry, state)}</strong>
          <span class="hero-balance-sub">${escapeHtml(tt('income.boxExpectedSub'))}</span>
        </div>
      </div>

      ${nextIncomeStripHtml}

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${renderIcon('trending-up', 18)} ${escapeHtml(tt('income.cardTitle'))}</h2>
            <p class="card-subtitle">
              ${escapeHtml(tt('income.monthlyTotalLabel'))} <strong>${formatMoney(totals.totalTry, state)}</strong>
              ${
                totals.hasVariable
                  ? escapeHtml(tt('income.rangeLabel', { min: formatMoney(totals.minTotalTry, state), max: formatMoney(totals.maxTotalTry, state) }))
                  : ''
              }
            </p>
          </div>
          <div class="segmented" role="tablist" aria-label="${escapeHtml(tt('income.modeAria'))}">
            <button type="button" class="segmented-btn ${state.incomeMode === 'single' ? 'active' : ''}" data-mode="single">
              ${escapeHtml(tt('income.modeSingle'))}
            </button>
            <button type="button" class="segmented-btn ${state.incomeMode === 'items' ? 'active' : ''}" data-mode="items">
              ${escapeHtml(tt('income.modeItems'))}
            </button>
          </div>
        </div>

        ${state.incomeMode === 'single' ? singleSectionHtml : itemsSectionHtml}
      </section>
    `;

    const goCalBtn = container.querySelector('#income-go-calendar-btn');
    if (goCalBtn) {
      goCalBtn.addEventListener('click', () => {
        if (typeof onNavigateFocus === 'function') onNavigateFocus('overview', 'today');
      });
    }

    // Geciken / Günü Gelen Gelir aksiyonları
    container.querySelectorAll('[data-due-received]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.toggleIncomeStatus(btn.dataset.dueReceived);
        App.UI.showToast(tt('income.toastMarkedReceived'));
      });
    });

    container.querySelectorAll('[data-due-postpone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.postponeIncome(btn.dataset.duePostpone, 3);
        App.UI.showToast(tt('income.toastPostponed'));
      });
    });

    container.querySelectorAll('[data-due-adjust]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const due = dueList.find((x) => x.id === btn.dataset.dueAdjust);
        if (due) openAdjustDueIncomeModal(due, state);
      });
    });

    // Mod geçişi
    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.setIncomeMode(btn.dataset.mode);
      });
    });

    // Tek Gelir olayları
    const singleForm = container.querySelector('#single-income-form');
    if (singleForm) {
      const paydaySel = container.querySelector('#payday-select');
      const weekendSel = container.querySelector('#single-weekend-rule');
      const statusBtn = container.querySelector('#single-status-toggle');

      paydaySel.addEventListener('change', (e) => {
        App.Store.setPayday(e.target.value);
      });

      weekendSel.addEventListener('change', (e) => {
        App.Store.setSingleIncomeOptions({ weekendRule: e.target.value });
        App.UI.showToast(tt('income.toastWeekendUpdated'));
      });

      statusBtn.addEventListener('click', () => {
        App.Store.toggleIncomeStatus('single_income');
      });

      singleForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = parseFloat(container.querySelector('#single-income-input').value);
        const amountTry = App.Utils.toTry(isNaN(raw) ? 0 : raw, state.currency, state.rates);
        App.Store.setSingleIncomeTry(amountTry);
        App.UI.showToast(tt('income.toastSaved'));
      });
    }

    // Çoklu Gelir olayları
    const openAddBtn = container.querySelector('#open-add-income-btn');
    if (openAddBtn) {
      openAddBtn.addEventListener('click', () => openIncomeItemModal(null, state));
    }

    container.querySelectorAll('[data-action="set-primary"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.setPrimaryIncome(btn.dataset.id);
        App.UI.showToast(tt('income.toastPrimaryUpdated'));
      });
    });

    container.querySelectorAll('[data-action="toggle-status"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.toggleIncomeStatus(btn.dataset.id);
        App.UI.showToast(tt('income.toastStatusUpdated'));
      });
    });

    container.querySelectorAll('[data-action="edit-income"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = state.incomeItems.find((i) => i.id === btn.dataset.id);
        if (item) openIncomeItemModal(item, state);
      });
    });

    container.querySelectorAll('[data-action="delete-income"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteIncomeItem(btn.dataset.id);
        if (!removed) return;
        App.UI.showToast(tt('income.toastDeleted'), {
          actionLabel: tt('common.undo'),
          duration: 5000,
          onAction: () => {
            App.Store.restoreIncomeItem(removed.item, removed.index, removed.prevPrimaryId);
            App.UI.showToast(tt('income.toastRestored'));
          },
        });
      });
    });
  }

  function openIncomeItemModal(existing, state) {
    const isEdit = Boolean(existing);
    const CF = App.Cashflow;
    const { escapeHtml } = App.Utils;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency];
    const freq = existing ? existing.frequency : 'monthly';
    const amtType = existing ? existing.amountType : 'fixed';
    const dayOfMonth = existing ? existing.dayOfMonth : state.payday || 15;
    const anchorDate = existing && existing.anchorDate ? existing.anchorDate : App.Utils.getTodayIso();
    const weekendRule = existing ? existing.weekendRule : 'none';
    const status = existing ? existing.status : 'received';

    let dayOptions = '';
    for (let d = 1; d <= 31; d++) {
      dayOptions += `<option value="${d}" ${dayOfMonth === d ? 'selected' : ''}>${escapeHtml(tt('income.dayOfMonthOpt', { day: d }))}</option>`;
    }

    const freqOptions = Object.keys(CF.FREQUENCY_LABELS)
      .map((k) => `<option value="${k}" ${k === freq ? 'selected' : ''}>${escapeHtml(CF.FREQUENCY_LABELS[k])}</option>`)
      .join('');

    const weekendOptions = Object.keys(CF.WEEKEND_RULE_LABELS)
      .map((k) => `<option value="${k}" ${k === weekendRule ? 'selected' : ''}>${escapeHtml(CF.WEEKEND_RULE_LABELS[k])}</option>`)
      .join('');

    const selectedAccountId = existing ? existing.accountId || '' : '';
    const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
    const accountOptions =
      `<option value="">${escapeHtml(tt('income.modalAccountNone'))}</option>` +
      (state.accounts || [])
        .map(
          (a) =>
            `<option value="${a.id}" ${a.id === selectedAccountId ? 'selected' : ''}>${accIcons[a.type] || '🏦'} ${escapeHtml(a.name)}</option>`
        )
        .join('');

    const existingTitle = existing
      ? existing.id === 'inc_ana' && existing.title === 'Maaş'
        ? tt('income.defaultSalaryTitle')
        : existing.title
      : '';

    const html = `
      <form id="income-item-modal-form" class="form-grid">
        <div class="field">
          <label for="inc-m-title">${escapeHtml(tt('income.modalTitleLabel'))}</label>
          <input id="inc-m-title" class="input" type="text" required placeholder="${escapeHtml(tt('income.modalTitlePh'))}" value="${escapeHtml(existingTitle)}" />
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="inc-m-type">${escapeHtml(tt('income.modalAmtTypeLabel'))}</label>
            <select id="inc-m-type" class="select">
              <option value="fixed" ${amtType === 'fixed' ? 'selected' : ''}>${escapeHtml(tt('income.modalAmtFixed'))}</option>
              <option value="variable" ${amtType === 'variable' ? 'selected' : ''}>${escapeHtml(tt('income.modalAmtVariable'))}</option>
            </select>
          </div>
          <div class="field">
            <label for="inc-m-amount" id="inc-m-amount-lbl">${escapeHtml(amtType === 'variable' ? tt('income.modalEstAmount') : tt('income.modalAmount'))} (${escapeHtml(currencyMeta.label)})</label>
            <input id="inc-m-amount" class="input" type="number" min="0" step="any" required value="${existing ? App.Utils.formatInputNumber(existing.amountTry, state) : ''}" placeholder="${escapeHtml(tt('income.modalAmountPh'))}" />
          </div>
        </div>

        <div id="inc-m-var-row" class="form-grid cols-2" style="${amtType === 'variable' ? '' : 'display:none;'}">
          <div class="field">
            <label for="inc-m-min">${escapeHtml(tt('income.modalMinLabel', { currency: currencyMeta.label }))}</label>
            <input id="inc-m-min" class="input" type="number" min="0" step="any" value="${existing && existing.minAmountTry ? App.Utils.formatInputNumber(existing.minAmountTry, state) : ''}" placeholder="${escapeHtml(tt('common.optional'))}" />
          </div>
          <div class="field">
            <label for="inc-m-max">${escapeHtml(tt('income.modalMaxLabel', { currency: currencyMeta.label }))}</label>
            <input id="inc-m-max" class="input" type="number" min="0" step="any" value="${existing && existing.maxAmountTry ? App.Utils.formatInputNumber(existing.maxAmountTry, state) : ''}" placeholder="${escapeHtml(tt('common.optional'))}" />
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="inc-m-freq">${escapeHtml(tt('income.modalFreqLabel'))}</label>
            <select id="inc-m-freq" class="select">${freqOptions}</select>
          </div>
          <div class="field" id="inc-m-day-wrap" style="${freq === 'monthly' ? '' : 'display:none;'}">
            <label for="inc-m-day">${escapeHtml(tt('income.modalDayLabel'))}</label>
            <select id="inc-m-day" class="select">${dayOptions}</select>
          </div>
          <div class="field" id="inc-m-date-wrap" style="${freq === 'monthly' ? 'display:none;' : ''}">
            <label for="inc-m-date">${escapeHtml(tt('income.modalDateLabel'))}</label>
            <input id="inc-m-date" class="input" type="date" value="${anchorDate}" />
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="inc-m-weekend">${escapeHtml(tt('income.weekendRuleLabel'))}</label>
            <select id="inc-m-weekend" class="select">${weekendOptions}</select>
          </div>
          <div class="field">
            <label for="inc-m-status">${escapeHtml(tt('income.modalStatusLabel'))}</label>
            <select id="inc-m-status" class="select">
              <option value="received" ${status === 'received' ? 'selected' : ''}>${escapeHtml(tt('income.statusReceivedFull'))}</option>
              <option value="expected" ${status === 'expected' ? 'selected' : ''}>${escapeHtml(tt('income.statusExpectedFull'))}</option>
            </select>
          </div>
        </div>

        <div class="field">
          <label for="inc-m-account">${escapeHtml(tt('income.modalAccountLabel'))}</label>
          <select id="inc-m-account" class="select">${accountOptions}</select>
          <span class="hint-text" style="font-size:0.74rem;">
            ${escapeHtml(
              (state.accounts || []).length > 0
                ? tt('income.modalAccountHintHas')
                : tt('income.modalAccountHintEmpty')
            )}
          </span>
        </div>

        ${
          !isEdit
            ? `<label style="display:inline-flex; align-items:center; gap:8px; font-size:0.85rem; color:var(--text-secondary); cursor:pointer;">
                <input id="inc-m-primary" type="checkbox" />
                ${escapeHtml(tt('income.markPrimaryTitle'))}
              </label>`
            : ''
        }

        <div class="modal-actions">
          <button type="button" id="inc-m-cancel" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(isEdit ? tt('common.update') : tt('income.saveIncomeBtn'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(
      isEdit ? tt('income.modalEditTitle') : tt('income.modalAddTitle'),
      html,
      (root, close) => {
        const typeSel = root.querySelector('#inc-m-type');
        const varRow = root.querySelector('#inc-m-var-row');
        const amtLbl = root.querySelector('#inc-m-amount-lbl');
        const freqSel = root.querySelector('#inc-m-freq');
        const dayWrap = root.querySelector('#inc-m-day-wrap');
        const dateWrap = root.querySelector('#inc-m-date-wrap');

        typeSel.addEventListener('change', () => {
          const isVar = typeSel.value === 'variable';
          varRow.style.display = isVar ? '' : 'none';
          amtLbl.textContent = (isVar ? tt('income.modalEstAmount') : tt('income.modalAmount')) + ' (' + currencyMeta.label + ')';
        });

        freqSel.addEventListener('change', () => {
          const isMonthly = freqSel.value === 'monthly';
          dayWrap.style.display = isMonthly ? '' : 'none';
          dateWrap.style.display = isMonthly ? 'none' : '';
        });

        root.querySelector('#inc-m-cancel').addEventListener('click', close);

        root.querySelector('#income-item-modal-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = root.querySelector('#inc-m-title').value;
          const amountType = typeSel.value;
          const rawAmt = parseFloat(root.querySelector('#inc-m-amount').value);
          const rawMin = parseFloat(root.querySelector('#inc-m-min').value);
          const rawMax = parseFloat(root.querySelector('#inc-m-max').value);

          const payload = {
            title,
            amountType,
            amountTry: App.Utils.toTry(isNaN(rawAmt) ? 0 : rawAmt, state.currency, state.rates),
            minAmountTry: App.Utils.toTry(isNaN(rawMin) ? 0 : rawMin, state.currency, state.rates),
            maxAmountTry: App.Utils.toTry(isNaN(rawMax) ? 0 : rawMax, state.currency, state.rates),
            frequency: freqSel.value,
            dayOfMonth: parseInt(root.querySelector('#inc-m-day').value, 10),
            anchorDate: root.querySelector('#inc-m-date').value || App.Utils.getTodayIso(),
            weekendRule: root.querySelector('#inc-m-weekend').value,
            status: root.querySelector('#inc-m-status').value,
            accountId: root.querySelector('#inc-m-account') ? root.querySelector('#inc-m-account').value : '',
            isPrimary: root.querySelector('#inc-m-primary')
              ? root.querySelector('#inc-m-primary').checked
              : existing.isPrimary,
          };

          if (isEdit) {
            App.Store.updateIncomeItem(existing.id, payload);
            App.UI.showToast(tt('income.toastItemUpdated'));
          } else {
            App.Store.addIncomeItem(payload);
            App.UI.showToast(tt('income.toastItemAdded'));
          }
          close();
        });
      }
    );
  }

  function openAdjustDueIncomeModal(due, state) {
    const { escapeHtml, formatMoney, formatInputNumber, toTry } = App.Utils;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency];
    const bufferBal = Number(state.buffer && state.buffer.balanceTry) || 0;

    const html = `
      <form id="due-adjust-form" class="form-grid">
        <p class="hint-text" style="margin:0;">
          ${tt('income.adjustPromptHtml', { title: escapeHtml(due.title), amount: formatMoney(due.amountTry, state) })}
        </p>
        <div class="field">
          <label for="due-actual-amt">${escapeHtml(tt('income.adjustActualLabel', { currency: currencyMeta.label }))}</label>
          <input id="due-actual-amt" class="input" type="number" min="0" step="any" required value="${formatInputNumber(due.amountTry, state)}" />
        </div>
        <div id="due-diff-box" class="hint-text"></div>
        <div class="modal-actions">
          <button type="button" id="due-adj-cancel" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(tt('income.adjustSubmitBtn'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(tt('income.adjustModalTitle'), html, (root, close) => {
      const inp = root.querySelector('#due-actual-amt');
      const diffBox = root.querySelector('#due-diff-box');

      function updateDiff() {
        const raw = parseFloat(inp.value);
        if (isNaN(raw) || raw < 0) {
          diffBox.innerHTML = '';
          return;
        }
        const actualTry = toTry(raw, state.currency, state.rates);
        const diff = actualTry - due.amountTry;
        if (Math.abs(diff) < 1) {
          diffBox.innerHTML = escapeHtml(tt('income.adjustSame'));
        } else if (diff > 0) {
          diffBox.innerHTML = `
            <div style="color:var(--success); font-weight:600; margin-bottom:6px;">
              ${escapeHtml(tt('income.adjustMore', { amount: formatMoney(diff, state) }))}
            </div>
            <label style="display:inline-flex; align-items:center; gap:7px; cursor:pointer;">
              <input id="due-send-buffer" type="checkbox" checked />
              ${escapeHtml(tt('income.adjustSendBuffer', { amount: formatMoney(diff, state) }))}
            </label>
          `;
        } else {
          const shortTry = Math.abs(diff);
          diffBox.innerHTML = `
            <div style="color:var(--danger); font-weight:600; margin-bottom:6px;">
              ${escapeHtml(tt('income.adjustLess', { amount: formatMoney(shortTry, state) }))}
            </div>
            ${
              bufferBal > 0
                ? `<label style="display:inline-flex; align-items:center; gap:7px; cursor:pointer;">
                    <input id="due-draw-buffer" type="checkbox" />
                    ${escapeHtml(tt('income.adjustDrawBuffer', { amount: formatMoney(Math.min(shortTry, bufferBal), state) }))}
                  </label>`
                : ''
            }
          `;
        }
      }

      inp.addEventListener('input', updateDiff);
      updateDiff();

      root.querySelector('#due-adj-cancel').addEventListener('click', close);
      root.querySelector('#due-adjust-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = parseFloat(inp.value);
        if (isNaN(raw) || raw < 0) return;
        const actualTry = toTry(raw, state.currency, state.rates);
        const diff = actualTry - due.amountTry;

        if (due.isSingle) {
          App.Store.setSingleIncomeTry(actualTry);
          App.Store.setSingleIncomeOptions({ status: 'received' });
        } else {
          App.Store.updateIncomeItem(due.id, { amountTry: actualTry, status: 'received' });
        }

        const sendBuf = root.querySelector('#due-send-buffer');
        if (diff > 0 && sendBuf && sendBuf.checked) {
          App.Store.depositToBuffer(diff, tt('income.adjustBufferDepositNote', { title: due.title }));
        }
        const drawBuf = root.querySelector('#due-draw-buffer');
        if (diff < 0 && drawBuf && drawBuf.checked) {
          App.Store.withdrawFromBuffer(Math.min(Math.abs(diff), bufferBal), tt('income.adjustBufferWithdrawNote', { title: due.title }));
        }

        App.UI.showToast(tt('income.toastAdjusted'));
        close();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.Income = { renderIncomeView };
})(window);
