/* ==========================================================================
   MaaşAkışı - Kapsamlı Gelir Yönetimi, Durum Takibi ve Nakit Akışı Takvimi
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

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
                <h3 class="card-title" style="font-size:0.96rem; color:var(--warning);">Günü Gelen / Geciken Beklenen Gelir</h3>
                <p class="card-subtitle">Planlanan tarihi gelen gelirinizi tek tıkla onaylayabilir, erteleyebilir veya gerçek tutarıyla güncelleyebilirsiniz.</p>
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
                      <span class="sub-badge soon">${d.daysOverdue === 0 ? 'Bugün bekleniyor' : d.daysOverdue + ' gün gecikti'}</span>
                    </div>
                    <div class="item-meta">Beklenen: ${formatMoney(d.amountTry, state)} (${escapeHtml(d.dateLabel)})</div>
                  </div>
                  <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary btn-sm" data-due-received="${d.id}">✓ Alındı</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-due-postpone="${d.id}">+3 Gün Ertele</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-due-adjust="${d.id}">Tutarı Güncelle</button>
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
      dayOptions += `<option value="${d}" ${state.payday === d ? 'selected' : ''}>Ayın ${d}. günü</option>`;
    }

    const weekendOptionsHtml = (selected) =>
      Object.keys(CF.WEEKEND_RULE_LABELS)
        .map(
          (k) =>
            `<option value="${k}" ${k === selected ? 'selected' : ''}>${CF.WEEKEND_RULE_LABELS[k]}</option>`
        )
        .join('');

    const nextInTitle = nextIn
      ? nextIn.daysLeft === 0
        ? 'Bugün!'
        : `${nextIn.daysLeft} gün kaldı`
      : 'Planlanmadı';

    const nextInMeta = nextIn
      ? `${nextIn.isVariable ? '~' : ''}${formatMoney(nextIn.amountTry, state)} · ${nextIn.title} (${nextIn.dateLabel})`
      : 'Gelir eklediğinizde burada görünür';

    // Tek Gelir (Sade) Görünümü
    const singleStatus = state.singleIncomeStatus || 'received';
    const singleSectionHtml = `
      <form id="single-income-form" class="form-grid" style="margin-top:14px;">
        <div class="form-grid cols-2">
          <div class="field">
            <label for="single-income-input">Aylık Toplam Gelir (${currencyMeta.label})</label>
            <input
              id="single-income-input"
              class="input"
              type="number"
              min="0"
              step="any"
              placeholder="Örn: 45000"
              value="${formatInputNumber(state.singleIncomeTry, state)}"
            />
          </div>
          <div class="field">
            <label for="payday-select">Maaş Günü</label>
            <select id="payday-select" class="select">${dayOptions}</select>
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="single-weekend-rule">Hafta Sonu Kuralı</label>
            <select id="single-weekend-rule" class="select">${weekendOptionsHtml(state.singleWeekendRule || 'none')}</select>
          </div>
          <div class="field">
            <label>Mevcut Dönem Durumu</label>
            <div style="display:flex; gap:8px; height:42px; align-items:center;">
              <button
                type="button"
                id="single-status-toggle"
                class="status-toggle-pill ${singleStatus}"
                style="flex:1; height:42px;"
              >
                ${singleStatus === 'received' ? '✓ Alındı (Cebimde)' : '⏳ Bekleniyor (Gelecek)'}
              </button>
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <span class="hint-text">Birden fazla geliriniz varsa üstten "Ayrı Kalemler" moduna geçebilirsiniz.</span>
          <button type="submit" class="btn btn-primary">Geliri Kaydet</button>
        </div>
      </form>
    `;

    // Çoklu Gelir Kalemleri Görünümü
    const itemsListHtml =
      state.incomeItems.length === 0
        ? `<div class="empty-state"><strong>Henüz gelir kalemi yok</strong><p>"Yeni Gelir Ekle" butonuna tıklayarak farklı tarih ve sıklıklarda gelirler ekleyebilirsiniz.</p></div>`
        : `<div class="list-stack">
            ${state.incomeItems
              .map((item) => {
                const occ = CF.getNextIncomeOccurrence(item);
                const effTry = CF.getEffectiveItemAmountTry(item);
                const freqLabel = CF.FREQUENCY_LABELS[item.frequency] || 'Aylık';
                const isVar = item.amountType === 'variable';
                const rangeMeta =
                  isVar && (item.minAmountTry > 0 || item.maxAmountTry > 0)
                    ? ` (${formatMoney(item.minAmountTry, state)} – ${formatMoney(item.maxAmountTry, state)})`
                    : '';
                const dateText = occ.isPast
                  ? `Geçti (${occ.dateLabel})`
                  : `${occ.dateLabel} ${occ.weekdayLabel}${occ.shifted ? ' · kaydırıldı' : ''}`;

                return `
                  <div class="list-item income-rich-row">
                    <div class="list-item-left">
                      <button
                        type="button"
                        class="btn-icon-sm ${item.isPrimary ? 'star-active' : ''}"
                        data-action="set-primary"
                        data-id="${item.id}"
                        title="${item.isPrimary ? 'Ana gelir' : 'Ana gelir olarak işaretle'}"
                      >
                        ${renderIcon('star', 17, item.isPrimary ? 'fill="currentColor"' : '')}
                      </button>
                      <div style="min-width:0;">
                        <div class="item-title">
                          <span>${escapeHtml(item.title)}</span>
                          <span class="row-date-badge ${occ.isPast && item.status === 'expected' ? 'overdue' : ''}">${escapeHtml(occ.dateLabel)}</span>
                          ${item.isPrimary ? '<span class="pill-tag">Ana Gelir</span>' : ''}
                          <span class="sub-badge">${escapeHtml(freqLabel)}</span>
                          ${isVar ? '<span class="sub-badge soon">Değişken</span>' : ''}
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
                        title="Durumu değiştir (Alındı / Bekleniyor)"
                      >
                        ${item.status === 'expected' ? '⏳ Bekleniyor' : '✓ Alındı'}
                      </button>
                      <span class="item-amount income">
                        ${isVar ? '~' : ''}${formatMoney(effTry, state)}
                      </span>
                      <button type="button" class="btn-icon-sm" data-action="edit-income" data-id="${item.id}" title="Düzenle">
                        ${renderIcon('edit', 16)}
                      </button>
                      <button type="button" class="btn-icon-sm danger" data-action="delete-income" data-id="${item.id}" title="Sil">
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
            Durum rozetine dokunarak tek tıkla <strong>Alındı / Bekleniyor</strong> değiştirebilirsiniz.
          </span>
          <button type="button" id="open-add-income-btn" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 15)} Yeni Gelir Ekle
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
              <span>Sıradaki Para Girişi: <strong>${escapeHtml(nextInTitle)}</strong></span>
            </div>
            <div class="item-meta">${escapeHtml(nextInMeta)}</div>
          </div>
          <button type="button" id="income-go-calendar-btn" class="btn btn-secondary btn-sm">
            Mini Takvim & Dip Noktası ›
          </button>
        </div>
      </section>
    `;

    container.innerHTML = `
      ${dueBannerHtml}
      <div class="hero-dual-balance" style="margin-top:0;">
        <div class="hero-balance-box primary">
          <span class="hero-balance-label">Alındı (Cebimde)</span>
          <strong class="hero-balance-num" style="color:var(--success);">${formatMoney(totals.receivedTry, state)}</strong>
          <span class="hero-balance-sub">Şu an fiilen elinizdeki gelir</span>
        </div>
        <div class="hero-balance-box secondary">
          <span class="hero-balance-label">Bekleniyor (Gelecek)</span>
          <strong class="hero-balance-num" style="color:var(--warning);">${formatMoney(totals.expectedTry, state)}</strong>
          <span class="hero-balance-sub">Dönem içinde gelecek tutar</span>
        </div>
      </div>

      ${nextIncomeStripHtml}

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${renderIcon('trending-up', 18)} Gelir ve Para Girişi</h2>
            <p class="card-subtitle">
              Aylık Toplam: <strong>${formatMoney(totals.totalTry, state)}</strong>
              ${
                totals.hasVariable
                  ? ` (Aralık: ${formatMoney(totals.minTotalTry, state)} – ${formatMoney(totals.maxTotalTry, state)})`
                  : ''
              }
            </p>
          </div>
          <div class="segmented" role="tablist" aria-label="Gelir görünüm modu">
            <button type="button" class="segmented-btn ${state.incomeMode === 'single' ? 'active' : ''}" data-mode="single">
              Tek Gelir (Sade)
            </button>
            <button type="button" class="segmented-btn ${state.incomeMode === 'items' ? 'active' : ''}" data-mode="items">
              Ayrı Kalemler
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
        App.UI.showToast('Gelir alındı olarak işaretlendi.');
      });
    });

    container.querySelectorAll('[data-due-postpone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.postponeIncome(btn.dataset.duePostpone, 3);
        App.UI.showToast('Gelir tarihi 3 gün ertelendi.');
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
        App.UI.showToast('Hafta sonu kuralı güncellendi.');
      });

      statusBtn.addEventListener('click', () => {
        App.Store.toggleIncomeStatus('single_income');
      });

      singleForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = parseFloat(container.querySelector('#single-income-input').value);
        const amountTry = App.Utils.toTry(isNaN(raw) ? 0 : raw, state.currency, state.rates);
        App.Store.setSingleIncomeTry(amountTry);
        App.UI.showToast('Gelir kaydedildi.');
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
        App.UI.showToast('Ana gelir güncellendi.');
      });
    });

    container.querySelectorAll('[data-action="toggle-status"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.toggleIncomeStatus(btn.dataset.id);
        App.UI.showToast('Gelir durumu güncellendi.');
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
        App.UI.showToast('Gelir kalemi silindi.', {
          actionLabel: 'Geri Al',
          duration: 5000,
          onAction: () => {
            App.Store.restoreIncomeItem(removed.item, removed.index, removed.prevPrimaryId);
            App.UI.showToast('Gelir kalemi geri yüklendi.');
          },
        });
      });
    });
  }

  function openIncomeItemModal(existing, state) {
    const isEdit = Boolean(existing);
    const CF = App.Cashflow;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency];
    const freq = existing ? existing.frequency : 'monthly';
    const amtType = existing ? existing.amountType : 'fixed';
    const dayOfMonth = existing ? existing.dayOfMonth : state.payday || 15;
    const anchorDate = existing && existing.anchorDate ? existing.anchorDate : App.Utils.getTodayIso();
    const weekendRule = existing ? existing.weekendRule : 'none';
    const status = existing ? existing.status : 'received';

    let dayOptions = '';
    for (let d = 1; d <= 31; d++) {
      dayOptions += `<option value="${d}" ${dayOfMonth === d ? 'selected' : ''}>Ayın ${d}. günü</option>`;
    }

    const freqOptions = Object.keys(CF.FREQUENCY_LABELS)
      .map((k) => `<option value="${k}" ${k === freq ? 'selected' : ''}>${CF.FREQUENCY_LABELS[k]}</option>`)
      .join('');

    const weekendOptions = Object.keys(CF.WEEKEND_RULE_LABELS)
      .map((k) => `<option value="${k}" ${k === weekendRule ? 'selected' : ''}>${CF.WEEKEND_RULE_LABELS[k]}</option>`)
      .join('');

    const selectedAccountId = existing ? existing.accountId || '' : '';
    const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
    const accountOptions =
      '<option value="">Belirtilmedi (Sadece bütçe kaydı)</option>' +
      (state.accounts || [])
        .map(
          (a) =>
            `<option value="${a.id}" ${a.id === selectedAccountId ? 'selected' : ''}>${accIcons[a.type] || '🏦'} ${App.Utils.escapeHtml(a.name)}</option>`
        )
        .join('');

    const html = `
      <form id="income-item-modal-form" class="form-grid">
        <div class="field">
          <label for="inc-m-title">Gelir Adı</label>
          <input id="inc-m-title" class="input" type="text" required placeholder="Örn: Maaş, Freelance, Kira, Prim" value="${existing ? App.Utils.escapeHtml(existing.title) : ''}" />
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="inc-m-type">Tutar Tipi</label>
            <select id="inc-m-type" class="select">
              <option value="fixed" ${amtType === 'fixed' ? 'selected' : ''}>Sabit Tutar</option>
              <option value="variable" ${amtType === 'variable' ? 'selected' : ''}>Değişken / Tahmini</option>
            </select>
          </div>
          <div class="field">
            <label for="inc-m-amount" id="inc-m-amount-lbl">${amtType === 'variable' ? 'Tahmini Tutar' : 'Tutar'} (${currencyMeta.label})</label>
            <input id="inc-m-amount" class="input" type="number" min="0" step="any" required value="${existing ? App.Utils.formatInputNumber(existing.amountTry, state) : ''}" placeholder="Örn: 35000" />
          </div>
        </div>

        <div id="inc-m-var-row" class="form-grid cols-2" style="${amtType === 'variable' ? '' : 'display:none;'}">
          <div class="field">
            <label for="inc-m-min">En Az (Min) (${currencyMeta.label})</label>
            <input id="inc-m-min" class="input" type="number" min="0" step="any" value="${existing && existing.minAmountTry ? App.Utils.formatInputNumber(existing.minAmountTry, state) : ''}" placeholder="Opsiyonel" />
          </div>
          <div class="field">
            <label for="inc-m-max">En Fazla (Max) (${currencyMeta.label})</label>
            <input id="inc-m-max" class="input" type="number" min="0" step="any" value="${existing && existing.maxAmountTry ? App.Utils.formatInputNumber(existing.maxAmountTry, state) : ''}" placeholder="Opsiyonel" />
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="inc-m-freq">Sıklık</label>
            <select id="inc-m-freq" class="select">${freqOptions}</select>
          </div>
          <div class="field" id="inc-m-day-wrap" style="${freq === 'monthly' ? '' : 'display:none;'}">
            <label for="inc-m-day">Geliş Günü</label>
            <select id="inc-m-day" class="select">${dayOptions}</select>
          </div>
          <div class="field" id="inc-m-date-wrap" style="${freq === 'monthly' ? 'display:none;' : ''}">
            <label for="inc-m-date">Tarih / Başlangıç</label>
            <input id="inc-m-date" class="input" type="date" value="${anchorDate}" />
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="inc-m-weekend">Hafta Sonu Kuralı</label>
            <select id="inc-m-weekend" class="select">${weekendOptions}</select>
          </div>
          <div class="field">
            <label for="inc-m-status">Dönem Durumu</label>
            <select id="inc-m-status" class="select">
              <option value="received" ${status === 'received' ? 'selected' : ''}>✓ Alındı (Cebimde)</option>
              <option value="expected" ${status === 'expected' ? 'selected' : ''}>⏳ Bekleniyor (Gelecek)</option>
            </select>
          </div>
        </div>

        <div class="field">
          <label for="inc-m-account">Yatırılacak Hesap (İsteğe bağlı)</label>
          <select id="inc-m-account" class="select">${accountOptions}</select>
          <span class="hint-text" style="font-size:0.74rem;">
            ${
              (state.accounts || []).length > 0
                ? 'Durum "Alındı" olduğunda seçili hesabın bakiyesini otomatik artırır.'
                : 'Varlık & Kartlar alt sekmesinden hesap eklediğinizde burada seçebilirsiniz.'
            }
          </span>
        </div>

        ${
          !isEdit
            ? `<label style="display:inline-flex; align-items:center; gap:8px; font-size:0.85rem; color:var(--text-secondary); cursor:pointer;">
                <input id="inc-m-primary" type="checkbox" />
                Ana gelir olarak işaretle
              </label>`
            : ''
        }

        <div class="modal-actions">
          <button type="button" id="inc-m-cancel" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Güncelle' : 'Geliri Kaydet'}</button>
        </div>
      </form>
    `;

    App.UI.openModal(
      isEdit ? 'Gelir Kalemini Düzenle' : 'Yeni Gelir Kalemi Ekle',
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
          amtLbl.textContent = (isVar ? 'Tahmini Tutar' : 'Tutar') + ' (' + currencyMeta.label + ')';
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
            App.UI.showToast('Gelir kalemi güncellendi.');
          } else {
            App.Store.addIncomeItem(payload);
            App.UI.showToast('Yeni gelir kalemi eklendi.');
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
          <strong>${escapeHtml(due.title)}</strong> için beklenen tutar <strong>${formatMoney(due.amountTry, state)}</strong> idi. Fiilen elinize geçen tutarı yazın:
        </p>
        <div class="field">
          <label for="due-actual-amt">Gerçekleşen Tutar (${currencyMeta.label})</label>
          <input id="due-actual-amt" class="input" type="number" min="0" step="any" required value="${formatInputNumber(due.amountTry, state)}" />
        </div>
        <div id="due-diff-box" class="hint-text"></div>
        <div class="modal-actions">
          <button type="button" id="due-adj-cancel" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">Kaydet & Alındı İşaretle</button>
        </div>
      </form>
    `;

    App.UI.openModal('Gelir Tutarını Güncelle', html, (root, close) => {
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
          diffBox.innerHTML = 'Beklenen tutarla aynı.';
        } else if (diff > 0) {
          diffBox.innerHTML = `
            <div style="color:var(--success); font-weight:600; margin-bottom:6px;">
              Beklenenden +${formatMoney(diff, state)} fazla geldi!
            </div>
            <label style="display:inline-flex; align-items:center; gap:7px; cursor:pointer;">
              <input id="due-send-buffer" type="checkbox" checked />
              Fazla gelen ${formatMoney(diff, state)} tutarını Tampon Kavanozuna aktar
            </label>
          `;
        } else {
          const shortTry = Math.abs(diff);
          diffBox.innerHTML = `
            <div style="color:var(--danger); font-weight:600; margin-bottom:6px;">
              Beklenenden ${formatMoney(shortTry, state)} eksik geldi.
            </div>
            ${
              bufferBal > 0
                ? `<label style="display:inline-flex; align-items:center; gap:7px; cursor:pointer;">
                    <input id="due-draw-buffer" type="checkbox" />
                    Eksik kısmın ${formatMoney(Math.min(shortTry, bufferBal), state)} kadarını Tampondan destekle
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
          App.Store.depositToBuffer(diff, due.title + ' fazla tutar');
        }
        const drawBuf = root.querySelector('#due-draw-buffer');
        if (diff < 0 && drawBuf && drawBuf.checked) {
          App.Store.withdrawFromBuffer(Math.min(Math.abs(diff), bufferBal), due.title + ' eksik telafisi');
        }

        App.UI.showToast('Gelir güncellendi ve alındı olarak işaretlendi.');
        close();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.Income = { renderIncomeView };
})(window);
