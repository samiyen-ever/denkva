/* ==========================================================================
   MaaşAkışı - Opsiyonel Modül: "Bunu Alırsam Ne Olur?" Simülatörü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  // Form girdilerini yeniden render sırasında kaybetmemek için geçici hafıza
  let draft = {
    amountDisplay: '',
    categoryId: '',
  };

  function evaluatePlanImpact(state, extraTry, categoryId) {
    const { formatMoney, getPaydayCountdown } = App.Utils;
    const totalIncomeTry = App.Store.getReceivedIncomeTry();
    const payBreak = App.Store.getPaymentBreakdown();
    const activeSubsTry = App.Store.getActiveSubscriptionsTry();
    const remainingBefore = payBreak.freeCashAfterUpcomingTry;
    const remainingAfter = remainingBefore - extraTry;

    const paydayInfo = getPaydayCountdown(state.payday);
    const daysLeft = Math.max(1, paydayInfo.daysLeft === 0 ? 30 : paydayInfo.daysLeft);
    const dailyBefore = Math.max(0, remainingBefore) / daysLeft;
    const dailyAfter = Math.max(0, remainingAfter) / daysLeft;

    if (totalIncomeTry <= 0) {
      return {
        remainingBefore,
        remainingAfter,
        dailyBefore,
        dailyAfter,
        daysLeft,
        status: 'warn',
        verdictTitle: 'Gelir girilmemiş',
        verdictDetail: 'Plan etkisini net görebilmek için önce aylık gelirinizi girmeniz gerekir.',
      };
    }

    const model = state.budgetModel || '50_30_20';
    let status = remainingAfter < 0 ? 'bad' : 'good';
    let verdictTitle = 'Bütçeniz bu harcamayı kaldırıyor';
    let verdictDetail = `Harcama sonrası maaş gününe kadar günde ${formatMoney(dailyAfter, state)} harcayabilirsiniz.`;

    if (remainingAfter < 0) {
      status = 'bad';
      verdictTitle = 'Bütçe Aşımı Oluşur!';
      verdictDetail = `Bu alım kalan bütçenizi ${formatMoney(Math.abs(remainingAfter), state)} aşar.`;
    } else if (model === '50_30_20') {
      const isNeed = App.Defaults.NEED_CATEGORY_IDS.includes(categoryId);
      const isSave = App.Defaults.SAVING_CATEGORY_IDS.includes(categoryId);
      let curBucket = 0;
      state.expenses.forEach((e) => {
        const amt = Number(e.amountTry) || 0;
        if (isNeed && App.Defaults.NEED_CATEGORY_IDS.includes(e.categoryId)) curBucket += amt;
        else if (!isNeed && !isSave && !App.Defaults.NEED_CATEGORY_IDS.includes(e.categoryId) && !App.Defaults.SAVING_CATEGORY_IDS.includes(e.categoryId)) {
          curBucket += amt;
        }
      });
      if (!isNeed && !isSave) curBucket += activeSubsTry;

      const bucketLimit = isNeed ? totalIncomeTry * 0.5 : totalIncomeTry * 0.3;
      const bucketName = isNeed ? 'Temel İhtiyaçlar (%50)' : 'İstekler & Yaşam (%30)';

      if (!isSave && curBucket + extraTry > bucketLimit) {
        status = 'warn';
        verdictTitle = `50/30/20: ${bucketName} sınırını aşar`;
        verdictDetail = `Bu harcama sonrası ${bucketName} dilimi hedefi ${formatMoney(curBucket + extraTry - bucketLimit, state)} geçer.`;
      } else {
        verdictTitle = '50/30/20 Planına Uygun';
      }
    } else if (model === 'pay_yourself_first') {
      const pct = state.savingsTargetPct || 20;
      const saveTarget = totalIncomeTry * (pct / 100);
      if (remainingAfter < saveTarget) {
        status = 'warn';
        verdictTitle = `Önce Kendine Öde (%${pct}) hedefine dokunur`;
        verdictDetail = `Kalan paranız ${formatMoney(saveTarget, state)} olan birikim hedefinizin altına iner.`;
      } else {
        verdictTitle = `Önce Kendine Öde (%${pct}) hedefi güvende`;
      }
    } else if (model === 'zero_based') {
      verdictTitle =
        remainingAfter === 0
          ? 'Sıfır Tabanlı Bütçe tam dengelenir'
          : `Sıfır Tabanlı: ${formatMoney(remainingAfter, state)} atanmamış kalır`;
    } else if (model === 'daily_limit') {
      const drop = dailyBefore - dailyAfter;
      if (dailyAfter < (totalIncomeTry / 30) * 0.4) {
        status = 'warn';
        verdictTitle = 'Günlük limit ciddi şekilde daralır';
      } else {
        verdictTitle = 'Günlük limit dengeli kalır';
      }
      verdictDetail = `Günlük harcama limitiniz ${formatMoney(drop, state)} azalarak ${formatMoney(dailyAfter, state)} olur.`;
    }

    return {
      remainingBefore,
      remainingAfter,
      dailyBefore,
      dailyAfter,
      daysLeft,
      status,
      verdictTitle,
      verdictDetail,
    };
  }

  // Faz 3: Özet -> Genel Akış altında kapalı/katlanır tek satırlık hızlı karar şeridi
  let stripOpen = false;

  function renderCompactSimulatorStrip(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, toTry } = App.Utils;
    const { renderIcon } = App.Icons;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency];

    if (!draft.categoryId || !state.categories.some((c) => c.id === draft.categoryId)) {
      draft.categoryId = state.categories[0].id;
    }

    const catOptions = state.categories
      .map(
        (c) =>
          `<option value="${c.id}" ${c.id === draft.categoryId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
      )
      .join('');

    container.innerHTML = `
      <details class="sim-strip-card" id="compact-sim-details" ${stripOpen ? 'open' : ''}>
        <summary class="sim-strip-summary">
          <span style="display:inline-flex; align-items:center; gap:7px;">
            ${renderIcon('sparkles', 15)}
            <strong>"Bunu Alırsam Ne Olur?"</strong>
            <span class="hint-text">Harcama öncesi tek satırda test et</span>
          </span>
          <span class="plan-guide-chevron">Test Et ▾</span>
        </summary>
        <div class="sim-strip-body">
          <div class="sim-strip-row">
            <input id="csim-amount" class="input" type="number" min="0" step="any" placeholder="Tutar (${currencyMeta.symbol})" value="${escapeHtml(draft.amountDisplay)}" style="height:38px; flex:1; min-width:110px;" />
            <select id="csim-cat" class="select" style="height:38px; flex:1; min-width:120px;">${catOptions}</select>
            <button type="button" id="csim-add-btn" class="btn btn-primary btn-sm" style="height:38px;" disabled>
              ${renderIcon('plus', 14)} Harcama Ekle
            </button>
          </div>
          <div id="csim-out" class="sim-strip-out"></div>
        </div>
      </details>
    `;

    const detailsEl = container.querySelector('#compact-sim-details');
    const amtEl = container.querySelector('#csim-amount');
    const catEl = container.querySelector('#csim-cat');
    const addBtn = container.querySelector('#csim-add-btn');
    const outEl = container.querySelector('#csim-out');

    detailsEl.addEventListener('toggle', () => {
      stripOpen = detailsEl.open;
      if (!detailsEl.open) {
        draft.amountDisplay = '';
        amtEl.value = '';
        refresh();
      }
    });

    function refresh() {
      draft.amountDisplay = amtEl.value;
      draft.categoryId = catEl.value;
      const raw = parseFloat(draft.amountDisplay);
      if (!(raw > 0)) {
        addBtn.disabled = true;
        outEl.innerHTML = `<span class="hint-text">Bir tutar yazdığınızda kalan bakiye ve günlük limit farkı anında görünür.</span>`;
        return;
      }
      addBtn.disabled = false;
      const extraTry = toTry(raw, state.currency, state.rates);
      const imp = evaluatePlanImpact(state, extraTry, draft.categoryId);
      const statusLbl = imp.status === 'good' ? 'Uygun' : imp.status === 'warn' ? 'Dikkat' : 'Riskli';
      const laborLine =
        App.Hub && App.Hub.formatLaborSentence ? App.Hub.formatLaborSentence(extraTry) : '';
      outEl.innerHTML = `
        <div class="sim-strip-verdict status-${imp.status}">
          <span class="plan-status ${imp.status}">${statusLbl}</span>
          <span>Kalan: <strong>${formatMoney(imp.remainingBefore, state)} → ${formatMoney(imp.remainingAfter, state)}</strong></span>
          <span>Günlük: <strong>${formatMoney(imp.dailyBefore, state)} → ${formatMoney(imp.dailyAfter, state)}</strong></span>
        </div>
        ${laborLine ? `<div class="labor-sim-line">⏱️ ${escapeHtml(laborLine)}</div>` : ''}
      `;
    }

    amtEl.addEventListener('input', refresh);
    catEl.addEventListener('change', refresh);
    addBtn.addEventListener('click', () => {
      const raw = parseFloat(amtEl.value);
      if (!(raw > 0)) return;
      const extraTry = toTry(raw, state.currency, state.rates);
      const catName = App.Store.getCategoryById(catEl.value).name;
      App.Store.addExpense({
        title: catName + ' Harcaması',
        amountTry: extraTry,
        categoryId: catEl.value,
        date: App.Utils.getTodayIso(),
        note: 'Hızlı simülatörden eklendi',
      });
      draft.amountDisplay = '';
      App.UI.showToast('Harcama giderlere eklendi.');
    });

    refresh();
  }

  App.Features = App.Features || {};
  App.Features.SimulatorModule = { renderCompactSimulatorStrip };
})(window);
