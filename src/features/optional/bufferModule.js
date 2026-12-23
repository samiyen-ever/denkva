/* ==========================================================================
   MaaşAkışı - Tampon / Kıt Günler Kavanozu Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderBufferModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney, formatDateTr } = App.Utils;
    const { renderIcon } = App.Icons;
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
        ? `<div class="jar-asset-pill">${escapeHtml(App.Utils.formatAssetAmount(assetType, assetAmount))} · Güncel: <strong>${formatMoney(balanceTry, state)}</strong></div>`
        : '';

    const historyHtml =
      history.length === 0
        ? `<div class="hint-text" style="margin-top:10px;">Henüz tampon hareketi yok. Artan bakiyenizden aktarım yaparak kıt günler için güvence oluşturabilirsiniz.</div>`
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
          <h3 class="card-title">${renderIcon('piggy-bank', 18)} Tampon / Kıt Günler Kavanozu</h3>
          <p class="card-subtitle">Fazla gelen veya artan tutarları kenara ayırın, sıkışık günlerde buradan destek çekin.</p>
        </div>
        <button type="button" id="buf-asset-btn" class="btn btn-secondary btn-sm" title="Tampon varlık türünü (TL/USD/EUR/Altın) ayarla">
          Varlık: ${assetType === 'GOLD' ? 'Altın' : assetType}
        </button>
      </div>

      <div class="buffer-hero">
        <div>
          <span class="item-meta">Tampon Bakiyesi</span>
          <div class="buffer-balance">${formatMoney(balanceTry, state)}</div>
          ${assetSubtitle}
          <span class="item-meta">
            Bu dönem net hareket: <strong>${periodNetTry >= 0 ? '+' : ''}${formatMoney(periodNetTry, state)}</strong>
          </span>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="buf-deposit-btn" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 14)} Tampona Aktar
          </button>
          <button type="button" id="buf-withdraw-btn" class="btn btn-secondary btn-sm" ${balanceTry <= 0 ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''}>
            Destek Çek
          </button>
        </div>
      </div>

      ${
        freeSurplusTry > 0
          ? `<div style="margin-top:10px;">
              <button type="button" id="buf-quick-surplus" class="chip">
                Serbest bakiyenin %10'unu (${formatMoney(Math.round(freeSurplusTry * 0.1), state)}) tek tıkla aktar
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
          App.Store.depositToBuffer(amt, 'Artan bakiyeden hızlı aktarım');
          App.UI.showToast('Tampon kavanozuna aktarıldı!');
        }
      });
    }
  }

  function openBufferAssetModal(state, curType, curAmt, curTry) {
    const html = `
      <form id="buf-asset-form" class="form-grid">
        <p class="hint-text" style="margin:0;">
          Tampon kavanozunu TL yerine döviz veya Gram Altın olarak takip ederseniz, kurlar güncellendikçe güncel karşılığı otomatik hesaplanır.
        </p>
        <div class="field">
          <label for="buf-asset-type">Varlık Türü</label>
          <select id="buf-asset-type" class="select">
            <option value="TRY" ${curType === 'TRY' ? 'selected' : ''}>Nakit TL (₺)</option>
            <option value="USD" ${curType === 'USD' ? 'selected' : ''}>Amerikan Doları ($)</option>
            <option value="EUR" ${curType === 'EUR' ? 'selected' : ''}>Euro (€)</option>
            <option value="GOLD" ${curType === 'GOLD' ? 'selected' : ''}>Gram Altın (gr)</option>
          </select>
        </div>
        <div id="buf-asset-qty-wrap" class="field" style="${curType === 'TRY' ? 'display:none;' : ''}">
          <label id="buf-asset-qty-lbl" for="buf-asset-qty">Varlık Miktarı</label>
          <input id="buf-asset-qty" class="input" type="number" min="0" step="any" value="${curType !== 'TRY' ? curAmt : ''}" placeholder="Örn: 4.5" />
        </div>
        <div class="modal-actions">
          <button type="button" id="buf-asset-cancel" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">Kaydet</button>
        </div>
      </form>
    `;

    App.UI.openModal('Tampon Varlık Türü', html, (root, close) => {
      const sel = root.querySelector('#buf-asset-type');
      const wrap = root.querySelector('#buf-asset-qty-wrap');
      const qtyInp = root.querySelector('#buf-asset-qty');
      const lbl = root.querySelector('#buf-asset-qty-lbl');

      function syncLabel() {
        const t = sel.value;
        wrap.style.display = t === 'TRY' ? 'none' : '';
        lbl.textContent =
          t === 'GOLD' ? 'Gram Altın Miktarı (gr)' : t === 'USD' ? 'USD Miktarı ($)' : 'EUR Miktarı (€)';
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
        App.UI.showToast('Tampon varlık türü güncellendi.');
        close();
      });
    });
  }

  function openBufferTransferModal(type, state, balanceTry, freeSurplusTry) {
    const isDeposit = type === 'deposit';
    const currencyMeta = App.Defaults.CURRENCIES[state.currency];
    const { formatMoney, toTry } = App.Utils;

    const html = `
      <form id="buf-modal-form" class="form-grid">
        <p class="hint-text" style="margin:0;">
          ${
            isDeposit
              ? `Mevcut serbest bakiyeniz: <strong>${formatMoney(freeSurplusTry, state)}</strong>. Tampona aktarılan tutar nakit bakiyenizden ayrılır.`
              : `Mevcut tampon bakiyeniz: <strong>${formatMoney(balanceTry, state)}</strong>. Çekilen tutar eldeki fiili nakdinize eklenir.`
          }
        </p>
        <div class="field">
          <label for="buf-amt">Tutar (${currencyMeta.label})</label>
          <input id="buf-amt" class="input" type="number" min="0.01" step="any" required placeholder="Örn: 1000" />
        </div>
        <div class="field">
          <label for="buf-note">Not (İsteğe bağlı)</label>
          <input id="buf-note" class="input" type="text" placeholder="${isDeposit ? 'Örn: Artan maaş, prim fazlası' : 'Örn: Fatura desteği, eksik gelir telafisi'}" />
        </div>
        <div class="modal-actions">
          <button type="button" id="buf-cancel" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">${isDeposit ? 'Tampona Aktar' : 'Tampondan Çek'}</button>
        </div>
      </form>
    `;

    App.UI.openModal(
      isDeposit ? 'Tampon Kavanozuna Aktar' : 'Tampondan Destek Çek',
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
            App.UI.showToast('Tampona aktarıldı.');
          } else {
            const ok = App.Store.withdrawFromBuffer(amtTry, note);
            App.UI.showToast(ok ? 'Tampondan destek çekildi.' : 'Yeterli tampon bakiyesi yok.');
          }
          close();
        });
      }
    );
  }

  App.Features = App.Features || {};
  App.Features.BufferModule = { renderBufferModule };
})(window);
