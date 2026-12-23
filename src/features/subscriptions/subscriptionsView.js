/* ==========================================================================
   MaaşAkışı - Abonelik Yönetimi ve Popüler Katalog Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderSubscriptionsView(container) {
    const snap = App.Hub ? App.Hub.getSnapshot() : { state: App.Store.getState(), priceHikes: null };
    const state = snap.state || App.Store.getState();
    const priceHikes = snap.priceHikes || { items: [], count: 0, totalMonthlyImpactTry: 0, bySubId: {} };
    const { escapeHtml, formatMoney, getPaydayCountdown } = App.Utils;
    const { renderIcon } = App.Icons;

    const subs = (state.subscriptions || []).map((s) => ({
      ...s,
      renewalInfo: getPaydayCountdown(s.renewalDay),
    }));

    const activeSubs = subs.filter((s) => s.active);
    const activeTotalTry = App.Store.getActiveSubscriptionsTry();
    const yearlyTotalTry = activeTotalTry * 12;

    // En yakın aktif yenileme
    const sortedActive = activeSubs
      .slice()
      .sort((a, b) => a.renewalInfo.daysLeft - b.renewalInfo.daysLeft);
    const nextRenewal = sortedActive[0] || null;

    // Tüm abonelikleri aktif olanlar üstte + yenileme günü yaklaşana göre sırala
    const sortedSubs = subs.slice().sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.renewalInfo.daysLeft - b.renewalInfo.daysLeft;
    });

    const addedTemplateIds = new Set(
      subs.filter((s) => s.templateId).map((s) => s.templateId)
    );

    const subsListHtml =
      sortedSubs.length === 0
        ? App.UI.renderEmptyState({
            iconName: 'repeat',
            title: 'Henüz kayıtlı aboneliğin yok',
            desc: 'Aşağıdaki katalogdan tek tıkla ekleyebilir veya kendi özel aboneliğini oluşturabilirsin.',
            actionId: 'empty-add-sub-btn',
            actionLabel: '+ Özel Abonelik Ekle',
            actionClass: 'btn-primary',
          })
        : `<div class="list-stack">
            ${sortedSubs
              .map((sub) => {
                const days = sub.renewalInfo.daysLeft;
                const renewalBadge = !sub.active
                  ? '<span class="sub-badge muted">Pasif</span>'
                  : days === 0
                  ? '<span class="sub-badge urgent">Bugün yenileniyor</span>'
                  : days <= 5
                  ? `<span class="sub-badge soon">${days} gün kaldı</span>`
                  : `<span class="sub-badge">${days} gün kaldı</span>`;

                const isYearly = sub.billingCycle === 'yearly';
                const monthNamesShort = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
                const dateBadgeLabel = isYearly
                  ? `Yıllık · ${sub.renewalDay} ${monthNamesShort[(sub.renewalMonth || 1) - 1] || 'Oca'}`
                  : `Ayın ${sub.renewalDay}'i`;
                const monthlyShareMeta = isYearly
                  ? ` · Aylık karşılığı: ${formatMoney((Number(sub.amountTry) || 0) / 12, state)}`
                  : '';
                const hikeInfo = priceHikes.bySubId ? priceHikes.bySubId[sub.id] : null;
                const hikeBadgeHtml = hikeInfo
                  ? `<span class="price-hike-badge" title="Önceki tutara göre artış">📈 +%${hikeInfo.pct} zam (önceki: ${formatMoney(hikeInfo.previousAmountTry, state)})</span>`
                  : '';

                return `
                  <div class="list-item ${sub.active ? '' : 'sub-inactive'}">
                    <div class="list-item-left">
                      <span class="sub-avatar" style="background:${escapeHtml(sub.color)};">
                        ${escapeHtml(sub.short || 'AB')}
                      </span>
                      <div style="min-width:0;">
                        <div class="item-title">
                          ${escapeHtml(sub.name)}
                          <span class="row-date-badge">${escapeHtml(dateBadgeLabel)}</span>
                          ${renewalBadge}
                          ${hikeBadgeHtml}
                        </div>
                        <div class="item-meta">
                          ${isYearly ? 'Yıllık yenileme' : 'Her ayın ' + sub.renewalDay + '. günü · ' + escapeHtml(sub.renewalInfo.dateLabel)}${escapeHtml(monthlyShareMeta)}
                        </div>
                      </div>
                    </div>
                    <div class="list-item-right" style="flex-wrap:wrap; justify-content:flex-end;">
                      ${
                        sub.active
                          ? `<button
                              type="button"
                              class="status-toggle-pill sm ${sub.paymentStatus === 'paid' ? 'received' : 'expected'}"
                              data-action="toggle-sub-pay"
                              data-id="${sub.id}"
                              title="Bu dönem ödeme durumu (Ödendi / Sıradaki)"
                            >
                              ${sub.paymentStatus === 'paid' ? '✓ Ödendi' : '⏳ Sıradaki'}
                            </button>`
                          : ''
                      }
                      <span class="item-amount ${sub.active ? 'expense' : ''}">
                        ${formatMoney(sub.amountTry, state)}
                      </span>
                      <label class="switch" title="${sub.active ? 'Pasif yap' : 'Aktif yap'}">
                        <input type="checkbox" data-action="toggle-sub" data-id="${sub.id}" ${sub.active ? 'checked' : ''} />
                        <span class="switch-slider"></span>
                      </label>
                      <button type="button" class="btn-icon-sm" data-action="edit-sub" data-id="${sub.id}" title="Düzenle">
                        ${renderIcon('edit', 16)}
                      </button>
                      <button type="button" class="btn-icon-sm danger" data-action="delete-sub" data-id="${sub.id}" title="Sil">
                        ${renderIcon('trash', 16)}
                      </button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    const catalogHtml = App.Defaults.POPULAR_SUBSCRIPTIONS.map((tpl) => {
      const isAdded = addedTemplateIds.has(tpl.id);
      return `
        <div class="catalog-card">
          <div class="catalog-card-top">
            <span class="sub-avatar sm" style="background:${escapeHtml(tpl.color)};">
              ${escapeHtml(tpl.short)}
            </span>
            <div style="min-width:0; flex:1;">
              <div class="catalog-name">${escapeHtml(tpl.name)}</div>
              <div class="item-meta">${formatMoney(tpl.defaultPriceTry, state)} / ay</div>
            </div>
          </div>
          <button
            type="button"
            class="btn ${isAdded ? 'btn-secondary' : 'btn-primary'} btn-sm"
            style="width:100%;"
            data-action="add-template"
            data-tpl-id="${tpl.id}"
          >
            ${isAdded ? renderIcon('check', 14) + ' Tekrar Ekle' : renderIcon('plus', 14) + ' Tek Tıkla Ekle'}
          </button>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card highlight">
          <div class="kpi-label">Aylık Aktif Abonelik</div>
          <div class="kpi-value">${formatMoney(activeTotalTry, state)}</div>
          <div class="kpi-meta">${activeSubs.length} aktif · ${subs.length - activeSubs.length} pasif abonelik</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Yıllık Toplam Maliyet</div>
          <div class="kpi-value">${formatMoney(yearlyTotalTry, state)}</div>
          <div class="kpi-meta">Aktif abonelikler giderlere dahil edilir</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Yaklaşan Yenileme</div>
          <div class="kpi-value" style="font-size:1.15rem;">
            ${nextRenewal ? escapeHtml(nextRenewal.name) : 'Yok'}
          </div>
          <div class="kpi-meta">
            ${
              nextRenewal
                ? nextRenewal.renewalInfo.daysLeft === 0
                  ? 'Bugün yenileniyor (' + formatMoney(nextRenewal.amountTry, state) + ')'
                  : nextRenewal.renewalInfo.daysLeft + ' gün kaldı (' + nextRenewal.renewalInfo.dateLabel + ')'
                : 'Aktif abonelik ekleyin'
            }
          </div>
        </div>
      </div>

      <section class="card gplay-banner">
        <div class="gplay-content">
          <div>
            <h3 class="card-title" style="font-size:0.95rem;">Google Play Aboneliklerini Kontrol Et</h3>
            <p class="card-subtitle" style="margin-top:4px;">
              Gizli veya unuttuğunuz bir mobil abonelik olup olmadığını görmek için Google Play abonelik sayfanızı açıp ne ödediğinize bakabilir, ardından aşağıda tek tıkla işaretleyebilirsiniz.
            </p>
          </div>
          <a
            href="https://play.google.com/store/account/subscriptions"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-secondary btn-sm"
            style="text-decoration:none;"
          >
            ${renderIcon('external-link', 15)}
            Google Play'de Gör
          </a>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${renderIcon('repeat', 18)} Aboneliklerim</h2>
            <p class="card-subtitle">Aktif abonelikler otomatik olarak toplam gider ve grafik akışlarına eklenir.</p>
          </div>
          <button type="button" id="add-custom-sub-btn" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 16)}
            Özel Abonelik Ekle
          </button>
        </div>
        ${(function () {
          const allHikes = Array.isArray(priceHikes.items) ? priceHikes.items : [];
          const subHikes = allHikes.filter((h) => h.kind === 'subscription');
          const expHikes = allHikes.filter((h) => h.kind === 'expense');
          if (subHikes.length === 0) return '';
          const subImpact = subHikes.reduce((s, h) => s + (Number(h.monthlyImpactTry) || 0), 0);
          const expImpact = expHikes.reduce((s, h) => s + (Number(h.monthlyImpactTry) || 0), 0);
          const extraExpNote =
            expHikes.length > 0
              ? ` · Giderlerde ayrıca ${expHikes.length} kalemde +${formatMoney(expImpact, state)}`
              : '';
          return `<div class="price-hike-summary-strip">
            <span>📈 Aboneliklerde <strong>${subHikes.length} kalemde</strong> zam yakalandı · Aylık etki: <strong>+${formatMoney(subImpact, state)}</strong>${extraExpNote}</span>
          </div>`;
        })()}
        ${subsListHtml}
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Popüler Abonelik Kataloğu</h2>
            <p class="card-subtitle">Tek tıkla ekleyin; ardından tutarı ve yenileme gününü dilediğiniz gibi düzenleyin.</p>
          </div>
        </div>
        <div class="catalog-grid">
          ${catalogHtml}
        </div>
      </section>
    `;

    // Olaylar
    container.querySelector('#add-custom-sub-btn').addEventListener('click', () => {
      openSubscriptionModal(null);
    });
    const emptySubBtn = container.querySelector('#empty-add-sub-btn');
    if (emptySubBtn) {
      emptySubBtn.addEventListener('click', () => openSubscriptionModal(null));
    }

    container.querySelectorAll('[data-action="add-template"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = App.Defaults.POPULAR_SUBSCRIPTIONS.find(
          (t) => t.id === btn.dataset.tplId
        );
        if (!tpl) return;
        const todayDay = new Date().getDate();
        App.Store.addSubscription({
          templateId: tpl.id,
          name: tpl.name,
          amountTry: tpl.defaultPriceTry,
          renewalDay: todayDay,
          active: true,
          color: tpl.color,
          short: tpl.short,
        });
        App.UI.showToast(tpl.name + ' aboneliklere eklendi.');
      });
    });

    container.querySelectorAll('[data-action="toggle-sub"]').forEach((chk) => {
      chk.addEventListener('change', () => {
        App.Store.toggleSubscriptionActive(chk.dataset.id);
        App.UI.showToast(chk.checked ? 'Abonelik aktif edildi.' : 'Abonelik pasif yapıldı.');
      });
    });

    container.querySelectorAll('[data-action="toggle-sub-pay"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.toggleSubscriptionPaymentStatus(btn.dataset.id);
      });
    });

    container.querySelectorAll('[data-action="edit-sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = (state.subscriptions || []).find((s) => s.id === btn.dataset.id);
        if (sub) openSubscriptionModal(sub);
      });
    });

    container.querySelectorAll('[data-action="delete-sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteSubscription(btn.dataset.id);
        if (!removed) return;
        App.UI.showToast('Abonelik silindi.', {
          actionLabel: 'Geri Al',
          duration: 5000,
          onAction: () => {
            App.Store.restoreSubscription(removed.item, removed.index);
            App.UI.showToast('Abonelik geri yüklendi.');
          },
        });
      });
    });
  }

  function openSubscriptionModal(existingSub) {
    const state = App.Store.getState();
    const isEdit = Boolean(existingSub);
    const currencyMeta = App.Defaults.CURRENCIES[state.currency];
    let selectedColor = existingSub ? existingSub.color : '#6366f1';

    const billingCycle = existingSub && existingSub.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const renewalMonth = existingSub && existingSub.renewalMonth ? existingSub.renewalMonth : new Date().getMonth() + 1;
    const monthNames = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const monthOptions = monthNames
      .map((m, idx) => `<option value="${idx + 1}" ${renewalMonth === idx + 1 ? 'selected' : ''}>${m}</option>`)
      .join('');

    let dayOptions = '';
    const currentDay = existingSub ? existingSub.renewalDay : new Date().getDate();
    for (let d = 1; d <= 31; d++) {
      dayOptions += `<option value="${d}" ${currentDay === d ? 'selected' : ''}>Ayın ${d}. günü</option>`;
    }

    const swatchesHtml = App.Defaults.CATEGORY_COLORS.map(
      (color) => `
        <button
          type="button"
          class="swatch-btn ${color === selectedColor ? 'selected' : ''}"
          style="background:${color};"
          data-color="${color}"
          aria-label="Renk seç"
        ></button>
      `
    ).join('');

    const html = `
      <form id="sub-form" class="form-grid">
        <div class="field">
          <label for="sub-name">Abonelik Adı</label>
          <input
            id="sub-name"
            class="input"
            type="text"
            placeholder="Örn: Spor Salonu, İnternet, Exxen"
            required
            value="${existingSub ? App.Utils.escapeHtml(existingSub.name) : ''}"
          />
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-cycle">Fatura Dönemi</label>
            <select id="sub-cycle" class="select">
              <option value="monthly" ${billingCycle === 'monthly' ? 'selected' : ''}>Aylık</option>
              <option value="yearly" ${billingCycle === 'yearly' ? 'selected' : ''}>Yıllık</option>
            </select>
          </div>
          <div class="field">
            <label for="sub-amount" id="sub-amount-lbl">${billingCycle === 'yearly' ? 'Yıllık Tutar' : 'Aylık Tutar'} (${currencyMeta.label})</label>
            <input
              id="sub-amount"
              class="input"
              type="number"
              min="0"
              step="any"
              placeholder="Örn: 149.90"
              required
              value="${existingSub ? App.Utils.formatInputNumber(existingSub.amountTry, state) : ''}"
            />
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-day">Yenileme Günü</label>
            <select id="sub-day" class="select">${dayOptions}</select>
          </div>
          <div class="field" id="sub-month-wrap" style="${billingCycle === 'yearly' ? '' : 'display:none;'}">
            <label for="sub-month">Yenileme Ayı</label>
            <select id="sub-month" class="select">${monthOptions}</select>
          </div>
        </div>

        <div class="field">
          <label>Renk</label>
          <div class="swatch-grid" id="sub-color-grid">${swatchesHtml}</div>
        </div>

        <div class="modal-actions">
          <button type="button" id="sub-cancel-btn" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Güncelle' : 'Abonelik Ekle'}</button>
        </div>
      </form>
    `;

    App.UI.openModal(
      isEdit ? 'Aboneliği Düzenle' : 'Özel Abonelik Ekle',
      html,
      (root, close) => {
        root.querySelector('#sub-cancel-btn').addEventListener('click', close);

        root.querySelectorAll('#sub-color-grid .swatch-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedColor = btn.dataset.color;
            root
              .querySelectorAll('#sub-color-grid .swatch-btn')
              .forEach((b) => b.classList.remove('selected'));
            btn.classList.add('selected');
          });
        });

        const cycleSel = root.querySelector('#sub-cycle');
        const monthWrap = root.querySelector('#sub-month-wrap');
        const amtLbl = root.querySelector('#sub-amount-lbl');
        cycleSel.addEventListener('change', () => {
          const isYr = cycleSel.value === 'yearly';
          monthWrap.style.display = isYr ? '' : 'none';
          amtLbl.textContent = (isYr ? 'Yıllık Tutar' : 'Aylık Tutar') + ' (' + currencyMeta.label + ')';
        });

        root.querySelector('#sub-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const name = root.querySelector('#sub-name').value;
          const rawAmount = parseFloat(root.querySelector('#sub-amount').value);
          const renewalDay = parseInt(root.querySelector('#sub-day').value, 10);
          const renewalMonth = parseInt(root.querySelector('#sub-month').value, 10);
          const cycle = cycleSel.value;
          if (!(rawAmount >= 0)) return;
          const amountTry = App.Utils.toTry(rawAmount, state.currency, state.rates);

          if (isEdit) {
            App.Store.updateSubscription(existingSub.id, {
              name,
              amountTry,
              billingCycle: cycle,
              renewalMonth,
              renewalDay,
              color: selectedColor,
            });
            App.UI.showToast('Abonelik güncellendi.');
          } else {
            App.Store.addSubscription({
              name,
              amountTry,
              billingCycle: cycle,
              renewalMonth,
              renewalDay,
              active: true,
              color: selectedColor,
            });
            App.UI.showToast('Abonelik eklendi.');
          }
          close();
        });
      }
    );
  }

  App.Features = App.Features || {};
  App.Features.Subscriptions = { renderSubscriptionsView };
})(window);
