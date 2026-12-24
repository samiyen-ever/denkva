/* ==========================================================================
   MaaşAkışı - Tampon / Kıt Günler Kavanozu Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderBufferModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, formatDateTr } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const payBreak = App.Store.getPaymentBreakdown();

    const buf = state.buffer || { balanceTry: 0, periodNetTry: 0, assetType: 'TRY', assetAmount: 0, history: [] };
    const assetType = buf.assetType || 'TRY';
    const assetAmount = Number(buf.assetAmount) || 0;
    const balanceTry = App.Store.getBufferLiveValueTry ? App.Store.getBufferLiveValueTry(buf, state.rates) : Number(buf.balanceTry) || 0;
    const periodNetTry = Number(buf.periodNetTry) || 0;
    const history = Array.isArray(buf.history) ? buf.history : [];
    const freeSurplusTry = Math.max(0, payBreak.freeCashAfterUpcomingTry);

    const assetSubtitle =
      assetType !== 'TRY'
        ? `<div class="jar-asset-pill">${escapeHtml(App.Utils.formatAssetAmount(assetType, assetAmount))} · ${escapeHtml(tt('buffer.liveValue'))} <strong>${formatMoney(balanceTry, state)}</strong></div>`
        : '';

    const historyHtml =
      history.length === 0
        ? `<div class="hint-text" style="margin-top:10px;">${escapeHtml(tt('buffer.emptyHistory'))}</div>`
        : `<div class="list-stack" style="margin-top:12px;">
            ${history
              .slice(0, 5)
              .map(
                (h) => `
              <div class="list-item" style="padding:9px 12px;">
                <div>
                  <div class="item-title" style="font-size:0.86rem;">${escapeHtml(h.note)}</div>
                  <div class="item-meta">${escapeHtml(formatDateTr(h.date))}</div>
                </div>
                <strong class="item-amount ${h.type === 'deposit' ? 'income' : 'expense'}">
                  ${h.type === 'deposit' ? '+' : '-'}${formatMoney(h.amountTry, state)}
                </strong>
              </div>
            `
              )
              .join('')}
          </div>`;

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">${renderIcon('piggy-bank', 18)} ${escapeHtml(tt('buffer.title'))}</h3>
          <p class="card-subtitle">${escapeHtml(tt('buffer.subtitle'))}</p>
        </div>
        <button type="button" id="buf-asset-btn" class="btn btn-secondary btn-sm" title="${escapeHtml(tt('buffer.assetBtnTitle'))}">
          ${escapeHtml(tt('buffer.assetBtnLabel', { asset: assetType === 'GOLD' ? tt('buffer.goldShort') : assetType }))}
        </button>
      </div>

      <div class="buffer-hero">
        <div>
          <span class="item-meta">${escapeHtml(tt('buffer.balanceLabel'))}</span>
          <div class="buffer-balance">${formatMoney(balanceTry, state)}</div>
          ${assetSubtitle}
          <span class="item-meta">
            ${escapeHtml(tt('buffer.periodNetLabel'))} <strong>${periodNetTry >= 0 ? '+' : ''}${formatMoney(periodNetTry, state)}</strong>
          </span>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="buf-deposit-btn" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 14)} ${escapeHtml(tt('buffer.depositBtn'))}
          </button>
          <button type="button" id="buf-withdraw-btn" class="btn btn-secondary btn-sm" ${balanceTry <= 0 ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''}>
            ${escapeHtml(tt('buffer.withdrawBtn'))}
          </button>
        </div>
      </div>

      ${
        freeSurplusTry > 0
          ? `<div style="margin-top:10px;">
              <button type="button" id="buf-quick-surplus" class="chip">
                ${escapeHtml(tt('buffer.quickSurplusBtn', { amount: formatMoney(Math.round(freeSurplusTry * 0.1), state) }))}
              </button>
            </div>`
          : ''
      }

      ${historyHtml}
    `;

    container.querySelector('#buf-asset-btn').addEventListener('click', () => {
      openBufferAssetModal(state, assetType, assetAmount, balanceTry);
    });

    container.querySelector('#buf-deposit-btn').addEventListener('click', () => {
      openBufferTransferModal('deposit', state, balanceTry, freeSurplusTry);
    });

    const withdrawBtn = container.querySelector('#buf-withdraw-btn');
    if (withdrawBtn && balanceTry > 0) {
      withdrawBtn.addEventListener('click', () => {
        openBufferTransferModal('withdraw', state, balanceTry, freeSurplusTry);
      });
    }

    const quickSurplus = container.querySelector('#buf-quick-surplus');
    if (quickSurplus) {
      quickSurplus.addEventListener('click', () => {
        const amt = Math.round(freeSurplusTry * 0.1);
        if (amt > 0) {
          App.Store.depositToBuffer(amt, tt('buffer.quickSurplusNote'));
          App.UI.showToast(tt('buffer.quickDepositedToast'));
        }
      });
    }
  }

  function openBufferAssetModal(state, curType, curAmt, curTry) {
    const { escapeHtml } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const html = `
      <form id="buf-asset-form" class="form-grid">
        <p class="hint-text" style="margin:0;">
          ${escapeHtml(tt('buffer.assetModalHint'))}
        </p>
        <div class="field">
          <label for="buf-asset-type">${escapeHtml(tt('buffer.assetTypeLabel'))}</label>
          <select id="buf-asset-type" class="select">
            <option value="TRY" ${curType === 'TRY' ? 'selected' : ''}>${escapeHtml(tt('buffer.assetTry'))}</option>
            <option value="USD" ${curType === 'USD' ? 'selected' : ''}>${escapeHtml(tt('buffer.assetUsd'))}</option>
            <option value="EUR" ${curType === 'EUR' ? 'selected' : ''}>${escapeHtml(tt('buffer.assetEur'))}</option>
            <option value="GOLD" ${curType === 'GOLD' ? 'selected' : ''}>${escapeHtml(tt('buffer.assetGold'))}</option>
          </select>
        </div>
        <div id="buf-asset-qty-wrap" class="field" style="${curType === 'TRY' ? 'display:none;' : ''}">
          <label id="buf-asset-qty-lbl" for="buf-asset-qty">${escapeHtml(tt('buffer.assetQtyLabel'))}</label>
          <input id="buf-asset-qty" class="input" type="number" min="0" step="any" value="${curType !== 'TRY' ? curAmt : ''}" placeholder="${escapeHtml(tt('buffer.assetQtyPlaceholder'))}" />
        </div>
        <div class="modal-actions">
          <button type="button" id="buf-asset-cancel" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(tt('common.save'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(tt('buffer.assetModalTitle'), html, (root, close) => {
      const sel = root.querySelector('#buf-asset-type');
      const wrap = root.querySelector('#buf-asset-qty-wrap');
      const qtyInp = root.querySelector('#buf-asset-qty');
      const lbl = root.querySelector('#buf-asset-qty-lbl');

      function syncLabel() {
        const t = sel.value;
        wrap.style.display = t === 'TRY' ? 'none' : '';
        lbl.textContent =
          t === 'GOLD' ? tt('buffer.qtyGold') : t === 'USD' ? tt('buffer.qtyUsd') : tt('buffer.qtyEur');
        if (t !== 'TRY' && !qtyInp.value && curTry > 0) {
          const unit = App.Utils.getAssetUnitTry(t, state.rates);
          qtyInp.value = (Math.round((curTry / unit) * 100) / 100).toString();
        }
      }
      sel.addEventListener('change', syncLabel);
      syncLabel();

      root.querySelector('#buf-asset-cancel').addEventListener('click', close);
      root.querySelector('#buf-asset-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const t = sel.value;
        const q = parseFloat(qtyInp.value);
        App.Store.setBufferAsset(t, t === 'TRY' ? curTry : Number.isFinite(q) && q >= 0 ? q : 0);
        App.UI.showToast(tt('buffer.assetUpdatedToast'));
        close();
      });
    });
  }

  function openBufferTransferModal(type, state, balanceTry, freeSurplusTry) {
    const isDeposit = type === 'deposit';
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = currencyMeta.code === 'TRY' ? tt('appShell.currTRY') : currencyMeta.label;
    const { escapeHtml, formatMoney, toTry } = App.Utils;

    const html = `
      <form id="buf-modal-form" class="form-grid">
        <p class="hint-text" style="margin:0;">
          ${
            isDeposit
              ? tt('buffer.depositHintHtml', { amount: formatMoney(freeSurplusTry, state) })
              : tt('buffer.withdrawHintHtml', { amount: formatMoney(balanceTry, state) })
          }
        </p>
        <div class="field">
          <label for="buf-amt">${escapeHtml(tt('buffer.amountLabel', { curr: currDisp }))}</label>
          <input id="buf-amt" class="input" type="number" min="0.01" step="any" required placeholder="${escapeHtml(tt('buffer.amountPlaceholder'))}" />
        </div>
        <div class="field">
          <label for="buf-note">${escapeHtml(tt('buffer.noteLabel'))}</label>
          <input id="buf-note" class="input" type="text" placeholder="${escapeHtml(isDeposit ? tt('buffer.noteDepositPlaceholder') : tt('buffer.noteWithdrawPlaceholder'))}" />
        </div>
        <div class="modal-actions">
          <button type="button" id="buf-cancel" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(isDeposit ? tt('buffer.depositBtn') : tt('buffer.withdrawSubmit'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(
      isDeposit ? tt('buffer.depositModalTitle') : tt('buffer.withdrawModalTitle'),
      html,
      (root, close) => {
        root.querySelector('#buf-cancel').addEventListener('click', close);
        root.querySelector('#buf-modal-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const raw = parseFloat(root.querySelector('#buf-amt').value);
          if (!(raw > 0)) return;
          const amtTry = toTry(raw, state.currency, state.rates);
          const note = root.querySelector('#buf-note').value;
          if (isDeposit) {
            App.Store.depositToBuffer(amtTry, note);
            App.UI.showToast(tt('buffer.depositedToast'));
          } else {
            const ok = App.Store.withdrawFromBuffer(amtTry, note);
            App.UI.showToast(ok ? tt('buffer.withdrawnToast') : tt('buffer.insufficientToast'));
          }
          close();
        });
      }
    );
  }

  App.Features = App.Features || {};
  App.Features.BufferModule = { renderBufferModule };
})(window);
