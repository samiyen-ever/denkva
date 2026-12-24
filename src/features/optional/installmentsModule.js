/* ==========================================================================
   MaaşAkışı - Opsiyonel Modül: Sabit Gider ve Taksit Takibi
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const daySuf = (d) => (App.I18n ? App.I18n.trNumberSuffix(d, 'acc') : "'i");

  function renderInstallmentsModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;

    const items = state.installments || [];
    const monthlyTotalTry = App.Store.getActiveInstallmentsTry();
    const totalRemainingDebtTry = items
      .filter((i) => i.active && i.type === 'installment' && i.remainingMonths > 0)
      .reduce((sum, i) => sum + (Number(i.monthlyAmountTry) || 0) * (Number(i.remainingMonths) || 0), 0);

    const listHtml =
      items.length === 0
        ? `<div class="empty-state">
            <strong>${escapeHtml(tt('optInst.emptyTitle'))}</strong>
            <p>${escapeHtml(tt('optInst.emptyDesc'))}</p>
          </div>`
        : `<div class="list-stack">
            ${items
              .map((item) => {
                const isInst = item.type === 'installment';
                const paid = isInst ? Math.max(0, item.totalMonths - item.remainingMonths) : 0;
                const pct = isInst && item.totalMonths > 0 ? Math.round((paid / item.totalMonths) * 100) : 0;
                const isDone = isInst && item.remainingMonths <= 0;

                return `
                  <div class="list-item ${item.active && !isDone ? '' : 'sub-inactive'}" style="flex-direction:column; align-items:stretch; gap:8px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                      <div class="list-item-left">
                        <span class="cat-badge-icon" style="background:${isInst ? '#0891b2' : '#4f46e5'};">
                          ${renderIcon(isInst ? 'credit-card' : 'calendar', 18)}
                        </span>
                        <div>
                          <div class="item-title">
                            ${escapeHtml(item.title)}
                            <span class="row-date-badge">${escapeHtml(tt('optInst.dayBadge', { day: item.dueDay, suf: daySuf(item.dueDay) }))}</span>
                            <span class="sub-badge ${isDone ? 'muted' : ''}">
                              ${escapeHtml(isDone ? tt('optInst.statusDone') : isInst ? tt('optInst.remainingBadge', { rem: item.remainingMonths, total: item.totalMonths }) : tt('optInst.typeFixed'))}
                            </span>
                          </div>
                          <div class="item-meta">
                            ${escapeHtml(tt('optInst.metaMonthlyDay', { day: item.dueDay }))}
                            ${isInst && !isDone ? escapeHtml(tt('optInst.metaTotalRem', { amount: formatMoney(item.monthlyAmountTry * item.remainingMonths, state) })) : ''}
                          </div>
                        </div>
                      </div>

                      <div class="list-item-right" style="flex-wrap:wrap; justify-content:flex-end;">
                        ${
                          item.active && !isDone
                            ? `<button
                                type="button"
                                class="status-toggle-pill sm ${item.paymentStatus === 'paid' ? 'received' : 'expected'}"
                                data-action="toggle-inst-pay"
                                data-id="${item.id}"
                                title="${escapeHtml(tt('optInst.payStatusTitle'))}"
                              >
                                ${escapeHtml(item.paymentStatus === 'paid' ? tt('optInst.statusPaid') : tt('optInst.statusUpcoming'))}
                              </button>`
                            : ''
                        }
                        <span class="item-amount ${item.active && !isDone ? 'expense' : ''}">
                          ${escapeHtml(tt('optInst.perMonthVal', { amount: formatMoney(item.monthlyAmountTry, state) }))}
                        </span>
                        ${
                          isInst && !isDone
                            ? `<button type="button" class="btn btn-secondary btn-sm" data-action="pay-one" data-id="${item.id}" title="${escapeHtml(tt('optInst.payOneTitle'))}">
                                ${escapeHtml(tt('optInst.payOneBtn'))}
                              </button>`
                            : ''
                        }
                        <label class="switch" title="${escapeHtml(item.active ? tt('optInst.toggleOffTitle') : tt('optInst.toggleOnTitle'))}">
                          <input type="checkbox" data-action="toggle-inst" data-id="${item.id}" ${item.active ? 'checked' : ''} />
                          <span class="switch-slider"></span>
                        </label>
                        <button type="button" class="btn-icon-sm danger" data-action="delete-inst" data-id="${item.id}" title="${escapeHtml(tt('optInst.deleteTitle'))}">
                          ${renderIcon('trash', 16)}
                        </button>
                      </div>
                    </div>

                    ${
                      isInst
                        ? `<div class="progress-track" style="height:6px;">
                            <div class="progress-fill" style="width:${pct}%; background:#0891b2;"></div>
                          </div>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')}
          </div>`;

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">${renderIcon('credit-card', 18)} ${escapeHtml(tt('optInst.title'))}</h3>
          <p class="card-subtitle">
            ${tt('optInst.subMonthlyHtml', { amount: formatMoney(monthlyTotalTry, state) })}
            ${totalRemainingDebtTry > 0 ? tt('optInst.subRemDebtHtml', { amount: formatMoney(totalRemainingDebtTry, state) }) : ''}
          </p>
        </div>
        <button type="button" id="add-inst-btn" class="btn btn-primary btn-sm">
          ${renderIcon('plus', 15)} ${escapeHtml(tt('optInst.btnAdd'))}
        </button>
      </div>
      ${listHtml}
    `;

    container.querySelector('#add-inst-btn').addEventListener('click', openAddInstallmentModal);

    container.querySelectorAll('[data-action="pay-one"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.payOneInstallment(btn.dataset.id);
        App.UI.showToast(tt('optInst.toastPaidOne'));
      });
    });

    container.querySelectorAll('[data-action="toggle-inst"]').forEach((chk) => {
      chk.addEventListener('change', () => {
        App.Store.toggleInstallmentActive(chk.dataset.id);
      });
    });

    container.querySelectorAll('[data-action="toggle-inst-pay"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.toggleInstallmentPaymentStatus(btn.dataset.id);
      });
    });

    container.querySelectorAll('[data-action="delete-inst"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.deleteInstallment(btn.dataset.id);
        App.UI.showToast(tt('optInst.toastDeleted'));
      });
    });
  }

  function openAddInstallmentModal() {
    const state = App.Store.getState();
    const { escapeHtml } = App.Utils;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    let dayOptions = '';
    for (let d = 1; d <= 31; d++) {
      dayOptions += `<option value="${d}" ${d === 1 ? 'selected' : ''}>${escapeHtml(tt('optInst.dayOption', { day: d }))}</option>`;
    }

    const html = `
      <form id="inst-form" class="form-grid">
        <div class="field">
          <label for="inst-type">${escapeHtml(tt('optInst.lblType'))}</label>
          <select id="inst-type" class="select">
            <option value="installment">${escapeHtml(tt('optInst.optInstallment'))}</option>
            <option value="fixed">${escapeHtml(tt('optInst.optFixed'))}</option>
          </select>
        </div>

        <div class="field">
          <label for="inst-title">${escapeHtml(tt('optInst.lblDesc'))}</label>
          <input id="inst-title" class="input" type="text" placeholder="${escapeHtml(tt('optInst.phDesc'))}" required />
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="inst-amount">${escapeHtml(tt('optInst.lblMonthly', { cur: currencyMeta.label }))}</label>
            <input id="inst-amount" class="input" type="number" min="0.01" step="any" placeholder="${escapeHtml(tt('optInst.phAmount'))}" required />
          </div>
          <div class="field">
            <label for="inst-day">${escapeHtml(tt('optInst.lblPayDay'))}</label>
            <select id="inst-day" class="select">${dayOptions}</select>
          </div>
        </div>

        <div id="inst-months-row" class="form-grid cols-2">
          <div class="field">
            <label for="inst-total">${escapeHtml(tt('optInst.lblTotalCount'))}</label>
            <input id="inst-total" class="input" type="number" min="1" max="120" value="6" />
          </div>
          <div class="field">
            <label for="inst-rem">${escapeHtml(tt('optInst.lblRemCount'))}</label>
            <input id="inst-rem" class="input" type="number" min="1" max="120" value="6" />
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" id="inst-cancel" class="btn btn-secondary">${escapeHtml(tt('optInst.btnCancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(tt('optInst.btnSave'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(tt('optInst.modalTitle'), html, (root, close) => {
      const typeSel = root.querySelector('#inst-type');
      const monthsRow = root.querySelector('#inst-months-row');
      const totalInp = root.querySelector('#inst-total');
      const remInp = root.querySelector('#inst-rem');

      typeSel.addEventListener('change', () => {
        monthsRow.style.display = typeSel.value === 'fixed' ? 'none' : '';
      });

      totalInp.addEventListener('input', () => {
        if (parseInt(remInp.value, 10) > parseInt(totalInp.value, 10)) {
          remInp.value = totalInp.value;
        }
      });

      root.querySelector('#inst-cancel').addEventListener('click', close);

      root.querySelector('#inst-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = parseFloat(root.querySelector('#inst-amount').value);
        if (!(raw > 0)) return;
        const monthlyAmountTry = App.Utils.toTry(raw, state.currency, state.rates);

        App.Store.addInstallment({
          type: typeSel.value,
          title: root.querySelector('#inst-title').value,
          monthlyAmountTry,
          dueDay: parseInt(root.querySelector('#inst-day').value, 10),
          totalMonths: parseInt(totalInp.value, 10),
          remainingMonths: parseInt(remInp.value, 10),
        });
        App.UI.showToast(tt('optInst.toastAdded'));
        close();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.InstallmentsModule = { renderInstallmentsModule };
})(window);
