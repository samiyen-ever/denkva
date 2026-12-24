/* ==========================================================================
   MaaşAkışı - Harcama Öncelik Sırası Modülü (Kritik vs. Ertelenebilir)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const tCat = (c) => (c ? (App.I18n ? App.I18n.translateCategoryName(c) : c.name) : '');
  const daySuf = (d) => (App.I18n ? App.I18n.trNumberSuffix(d, 'acc') : "'i");

  function collectUpcomingObligations(state) {
    const items = [];

    // Sıradaki (ödenmemiş) harcamalar
    state.expenses
      .filter((e) => e.status === 'upcoming' && (Number(e.amountTry) || 0) > 0)
      .forEach((e) => {
        items.push({
          kind: 'expense',
          id: e.id,
          title: e.title,
          meta: tCat(App.Store.getCategoryById(e.categoryId)),
          amountTry: Number(e.amountTry) || 0,
          priority: e.priority === 'critical' ? 'critical' : 'flexible',
        });
      });

    // Sıradaki (ödenmemiş) aktif abonelikler
    (state.subscriptions || [])
      .filter((s) => s.active && s.paymentStatus !== 'paid' && (Number(s.amountTry) || 0) > 0)
      .forEach((s) => {
        items.push({
          kind: 'subscription',
          id: s.id,
          title: s.name,
          meta: tt('optPrio.metaSub', { day: s.renewalDay, suf: daySuf(s.renewalDay) }),
          amountTry: Number(s.amountTry) || 0,
          priority: s.priority === 'critical' ? 'critical' : 'flexible',
        });
      });

    // Sıradaki (ödenmemiş) aktif sabit gider & taksitler
    if (state.modules && state.modules.installments) {
      (state.installments || [])
        .filter((i) => i.active && i.paymentStatus !== 'paid' && (i.type === 'fixed' || (Number(i.remainingMonths) || 0) > 0))
        .forEach((i) => {
          items.push({
            kind: 'installment',
            id: i.id,
            title: i.title,
            meta: tt('optPrio.metaInst', {
              type: i.type === 'fixed' ? tt('optPrio.typeFixed') : tt('optPrio.typeInstallment'),
              day: i.dueDay,
              suf: daySuf(i.dueDay),
            }),
            amountTry: Number(i.monthlyAmountTry) || 0,
            priority: i.priority === 'flexible' ? 'flexible' : 'critical',
          });
        });
    }

    return items;
  }

  function renderPriorityModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;
    const payBreak = App.Store.getPaymentBreakdown();
    const cashOnHandTry = payBreak.cashOnHandTry;

    const allUpcoming = collectUpcomingObligations(state);
    const critical = allUpcoming
      .filter((i) => i.priority === 'critical')
      .sort((a, b) => b.amountTry - a.amountTry);
    const flexible = allUpcoming
      .filter((i) => i.priority !== 'critical')
      .sort((a, b) => b.amountTry - a.amountTry);

    const criticalTotal = critical.reduce((s, i) => s + i.amountTry, 0);
    const flexibleTotal = flexible.reduce((s, i) => s + i.amountTry, 0);

    // Kümülatif nakit karşılama hesabı (önce kritik, sonra esnek)
    let runningCash = cashOnHandTry;
    function renderGroup(list) {
      if (list.length === 0) {
        return `<div class="hint-text" style="padding:8px 0;">${escapeHtml(tt('optPrio.emptyGroup'))}</div>`;
      }
      return `
        <div class="list-stack">
          ${list
            .map((item) => {
              const covered = runningCash >= item.amountTry;
              runningCash -= item.amountTry;
              return `
                <div class="list-item" style="flex-wrap:wrap;">
                  <div>
                    <div class="item-title">
                      <span>${escapeHtml(item.title)}</span>
                      <span class="mini-alert ${covered ? 'good-tag' : 'danger'}">
                        ${escapeHtml(covered ? tt('optPrio.covered') : tt('optPrio.notCovered'))}
                      </span>
                    </div>
                    <div class="item-meta">${escapeHtml(item.meta)}</div>
                  </div>
                  <div class="list-item-right">
                    <strong class="item-amount expense">${formatMoney(item.amountTry, state)}</strong>
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      data-flip-kind="${item.kind}"
                      data-flip-id="${item.id}"
                      title="${escapeHtml(tt('optPrio.flipTitle'))}"
                    >
                      ${escapeHtml(item.priority === 'critical' ? tt('optPrio.makeFlexible') : tt('optPrio.makeCritical'))}
                    </button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">${renderIcon('layers', 18)} ${escapeHtml(tt('optPrio.title'))}</h3>
          <p class="card-subtitle">
            ${tt('optPrio.subHtml', { cash: formatMoney(cashOnHandTry, state) })}
          </p>
        </div>
      </div>

      ${
        allUpcoming.length === 0
          ? `<div class="empty-state">
              <strong>${escapeHtml(tt('optPrio.emptyTitle'))}</strong>
              <p>${escapeHtml(tt('optPrio.emptyDesc'))}</p>
            </div>`
          : `
            <div class="priority-group">
              <div class="priority-group-head">
                <strong>${escapeHtml(tt('optPrio.group1Title'))}</strong>
                <span>${formatMoney(criticalTotal, state)}</span>
              </div>
              ${renderGroup(critical)}
            </div>

            <div class="divider"></div>

            <div class="priority-group">
              <div class="priority-group-head">
                <strong>${escapeHtml(tt('optPrio.group2Title'))}</strong>
                <span>${formatMoney(flexibleTotal, state)}</span>
              </div>
              ${renderGroup(flexible)}
            </div>
          `
      }
    `;

    container.querySelectorAll('[data-flip-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.toggleItemPriority(btn.dataset.flipKind, btn.dataset.flipId);
        App.UI.showToast(tt('optPrio.toastUpdated'));
      });
    });
  }

  function openPriorityModal() {
    App.UI.openModal(tt('optPrio.modalTitle'), '<div id="priority-modal-mount"></div>', (root) => {
      const mount = root.querySelector('#priority-modal-mount');
      function draw() {
        if (!document.body.contains(mount)) return;
        renderPriorityModule(mount);
      }
      draw();
      const unsub = App.Store.subscribe(() => {
        if (!document.body.contains(mount)) {
          unsub();
          return;
        }
        draw();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.PriorityModule = { renderPriorityModule, openPriorityModal };
})(window);
