/* ==========================================================================
   MaaşAkışı - Harcama Öncelik Sırası Modülü (Kritik vs. Ertelenebilir)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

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
          meta: App.Store.getCategoryById(e.categoryId).name,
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
          meta: `Abonelik · Ayın ${s.renewalDay}'i`,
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
            meta: `${i.type === 'fixed' ? 'Sabit Gider' : 'Taksit'} · Ayın ${i.dueDay}'i`,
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
    function renderGroup(list, groupTitle, badgeClass) {
      if (list.length === 0) {
        return `<div class="hint-text" style="padding:8px 0;">Bu grupta sıradaki ödeme yok.</div>`;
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
                        ${covered ? 'Nakit Karşılıyor' : 'Nakit Yetmiyor'}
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
                      title="Öncelik grubunu değiştir"
                    >
                      ${item.priority === 'critical' ? 'Esnek Yap' : 'Kritik Yap'}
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
          <h3 class="card-title">${renderIcon('layers', 18)} Harcama Öncelik Sırası</h3>
          <p class="card-subtitle">
            Eldeki Fiili Nakit: <strong>${formatMoney(cashOnHandTry, state)}</strong> · Sıkışık dönemlerde önce hangi ödemelerin yapılacağını düzenleyin.
          </p>
        </div>
      </div>

      ${
        allUpcoming.length === 0
          ? `<div class="empty-state">
              <strong>Sıradaki (bekleyen) ödeme görünmüyor</strong>
              <p>Gider, abonelik veya taksitlerinizden "Sıradaki" durumundakiler burada öncelik sırasına göre listelenir.</p>
            </div>`
          : `
            <div class="priority-group">
              <div class="priority-group-head">
                <strong>1. Önce Ödenecekler (Kritik / Sabit)</strong>
                <span>${formatMoney(criticalTotal, state)}</span>
              </div>
              ${renderGroup(critical, 'Kritik', 'danger')}
            </div>

            <div class="divider"></div>

            <div class="priority-group">
              <div class="priority-group-head">
                <strong>2. Ertelenebilir / Esnek Kalemler</strong>
                <span>${formatMoney(flexibleTotal, state)}</span>
              </div>
              ${renderGroup(flexible, 'Esnek', 'warn')}
            </div>
          `
      }
    `;

    container.querySelectorAll('[data-flip-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.toggleItemPriority(btn.dataset.flipKind, btn.dataset.flipId);
        App.UI.showToast('Öncelik sırası güncellendi.');
      });
    });
  }

  function openPriorityModal() {
    App.UI.openModal('Harcama Öncelik Sırası', '<div id="priority-modal-mount"></div>', (root) => {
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
