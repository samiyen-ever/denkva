/* ==========================================================================
   MaaşAkışı - Faz 12: BYOK Fiş & Dekont Okuyucu (Canvas 1280px JPEG 0.82)
   Kayıtlı BYOK API anahtarını kullanır; görsel kesinlikle localStorage'a yazılmaz.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const MAX_EDGE_PX = 1280;
  const JPEG_QUALITY = 0.82;

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getLocale = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');
  const tCat = (c) => (c ? (App.I18n ? App.I18n.translateCategoryName(c) : c.name) : '');

  function hasConfiguredByokKey(state) {
    const st = state || (App.Store ? App.Store.getState() : null);
    return Boolean(st && st.aiConfig && String(st.aiConfig.apiKey || '').trim());
  }

  function normTr(str) {
    return String(str || '').toLocaleLowerCase(getLocale()).trim();
  }

  // Görseli tarayıcıda HTML5 Canvas ile max 1280px kenar ve JPEG 0.82 kalitesine küçültür
  function optimizeImageToJpeg(fileOrBlob) {
    return new Promise((resolve, reject) => {
      if (!fileOrBlob || !String(fileOrBlob.type || '').startsWith('image/')) {
        reject(new Error(tt('receipt.errInvalidImage')));
        return;
      }
      const objectUrl = URL.createObjectURL(fileOrBlob);
      const img = new Image();
      img.onload = function () {
        try {
          let w = img.naturalWidth || img.width || 1;
          let h = img.naturalHeight || img.height || 1;
          if (w > MAX_EDGE_PX || h > MAX_EDGE_PX) {
            if (w >= h) {
              h = Math.max(1, Math.round((h * MAX_EDGE_PX) / w));
              w = MAX_EDGE_PX;
            } else {
              w = Math.max(1, Math.round((w * MAX_EDGE_PX) / h));
              h = MAX_EDGE_PX;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
          const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
          URL.revokeObjectURL(objectUrl);
          resolve({ dataUrl, base64, width: w, height: h });
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error(tt('receipt.errProcessFail')));
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(objectUrl);
        reject(new Error(tt('receipt.errReadFail')));
      };
      img.src = objectUrl;
    });
  }

  function extractReceiptJson(rawText) {
    const cleaned = String(rawText || '')
      .replace(/```(?:json)?/gi, '')
      .replace(/```/g, '')
      .trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) {
      throw new Error(tt('receipt.errBadJson'));
    }
    const obj = JSON.parse(cleaned.slice(start, end + 1));
    const type = obj.type === 'income' ? 'income' : 'expense';
    const rawNum =
      typeof obj.amount === 'number'
        ? obj.amount
        : parseFloat(String(obj.amount || '0').replace(/[^\d.,]/g, '').replace(',', '.'));
    const amount = Number.isFinite(rawNum) && rawNum > 0 ? Math.round(rawNum * 100) / 100 : 0;
    const rawCur = String(obj.currency || 'TRY').toUpperCase();
    const currency = ['TRY', 'USD', 'EUR', 'RUB'].includes(rawCur) ? rawCur : 'TRY';
    const dateOk = typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date.trim());
    return {
      type,
      title: String(obj.title || '').trim() || (type === 'income' ? tt('receipt.defaultIncomeTitle') : tt('receipt.defaultExpenseTitle')),
      amount,
      currency,
      date: dateOk ? obj.date.trim() : App.Utils.getTodayIso(),
      category: String(obj.category || '').trim(),
      accountHint: String(obj.accountHint || '').trim(),
      confidenceNote: String(obj.confidenceNote || '').trim(),
    };
  }

  function matchCategoryId(catName, title, categories) {
    const list = categories || [];
    if (list.length === 0) return 'cat_diger';
    const q = normTr(catName);
    if (q) {
      const exact = list.find((c) => normTr(tCat(c)) === q || normTr(c.name) === q);
      if (exact) return exact.id;
      const partial = list.find(
        (c) =>
          normTr(tCat(c)).includes(q) ||
          q.includes(normTr(tCat(c))) ||
          normTr(c.name).includes(q) ||
          q.includes(normTr(c.name))
      );
      if (partial) return partial.id;
    }
    if (App.Features.QuickEntryBar && App.Features.QuickEntryBar.guessCategoryId) {
      return App.Features.QuickEntryBar.guessCategoryId(`${title} ${catName}`, list);
    }
    const diger = list.find((c) => c.id === 'cat_diger');
    return diger ? diger.id : list[0].id;
  }

  function matchAccountId(accountHint, accounts) {
    const q = normTr(accountHint);
    if (!q || !Array.isArray(accounts) || accounts.length === 0) return '';
    const exact = accounts.find((a) => normTr(a.name) === q);
    if (exact) return exact.id;
    const partial = accounts.find((a) => normTr(a.name).includes(q) || q.includes(normTr(a.name)));
    return partial ? partial.id : '';
  }

  function openReceiptScannerModal() {
    const state = App.Store.getState();
    if (!hasConfiguredByokKey(state)) {
      App.UI.showToast(tt('receipt.toastNeedKey'));
      return;
    }

    const modalState = {
      step: 'pick', // 'pick' | 'scanning' | 'confirm'
      previewUrl: '',
      sizeLabel: '',
      error: '',
      result: null,
    };

    let pasteHandler = null;

    async function processImageFile(fileOrBlob, root, close) {
      modalState.error = '';
      modalState.step = 'scanning';
      render(root, close);

      try {
        const opt = await optimizeImageToJpeg(fileOrBlob);
        modalState.previewUrl = opt.dataUrl;
        modalState.sizeLabel = `${opt.width}×${opt.height}px JPEG`;
        render(root, close);

        const latest = App.Store.getState();
        const catNames = (latest.categories || []).map((c) => tCat(c)).join(', ');
        const accNames = (latest.accounts || []).map((a) => a.name).join(', ');
        const todayIso = App.Utils.getTodayIso();

        const systemPrompt = tt('receipt.sysPrompt');
        const schema = '{"type":"expense"|"income","title":"...","amount":123.45,"currency":"TRY"|"USD"|"EUR"|"RUB","date":"YYYY-MM-DD","category":"...","accountHint":"...","confidenceNote":"..."}';
        const userPrompt = [
          tt('receipt.userPrompt1'),
          schema,
          tt('receipt.userPrompt3', { today: todayIso }),
          tt('receipt.userPrompt4', { cats: catNames || tt('receipt.fallbackCatOther') }),
          accNames ? tt('receipt.userPrompt5WithAcc', { accs: accNames }) : tt('receipt.userPrompt5NoAcc'),
          tt('receipt.userPrompt6'),
        ].join('\n');

        const rawReply = await App.Features.AiAssistantModule.callAiProviderWithImage(
          latest.aiConfig,
          systemPrompt,
          userPrompt,
          opt.base64
        );

        const parsed = extractReceiptJson(rawReply);
        modalState.result = {
          ...parsed,
          categoryId: matchCategoryId(parsed.category, parsed.title, latest.categories),
          accountId: matchAccountId(parsed.accountHint, latest.accounts),
        };
        modalState.step = 'confirm';
      } catch (err) {
        modalState.error = (err && err.message) || tt('receipt.errScanUnexpected');
        modalState.step = 'pick';
      }
      render(root, close);
    }

    function render(root, close) {
      const latest = App.Store.getState();
      const { escapeHtml } = App.Utils;

      if (modalState.step === 'scanning') {
        root.innerHTML = `
          <div class="form-grid" style="gap:12px;">
            ${
              modalState.previewUrl
                ? `<div class="receipt-preview-box">
                    <img src="${modalState.previewUrl}" alt="${escapeHtml(tt('receipt.previewAlt'))}" class="receipt-preview-img" />
                    <span class="hint-text">${escapeHtml(tt('receipt.resizedLabel', { size: modalState.sizeLabel }))}</span>
                  </div>`
                : ''
            }
            <div class="receipt-scanning-box">
              <strong>${escapeHtml(tt('receipt.scanningTitle'))}</strong>
              <span class="hint-text">${escapeHtml(tt('receipt.scanningSub'))}</span>
            </div>
          </div>
        `;
        return;
      }

      if (modalState.step === 'confirm' && modalState.result) {
        const r = modalState.result;
        const catOpts = (latest.categories || [])
          .map(
            (c) =>
              `<option value="${c.id}" ${c.id === r.categoryId ? 'selected' : ''}>${escapeHtml(tCat(c))}</option>`
          )
          .join('');
        const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
        const accOpts =
          `<option value="">${escapeHtml(tt('receipt.accountNone'))}</option>` +
          (latest.accounts || [])
            .map(
              (a) =>
                `<option value="${a.id}" ${a.id === r.accountId ? 'selected' : ''}>${accIcons[a.type] || '🏦'} ${escapeHtml(a.name)}</option>`
            )
            .join('');

        root.innerHTML = `
          <form id="receipt-confirm-form" class="form-grid" style="gap:10px;">
            ${
              modalState.previewUrl
                ? `<div class="receipt-preview-box compact">
                    <img src="${modalState.previewUrl}" alt="${escapeHtml(tt('receipt.previewAlt'))}" class="receipt-preview-img sm" />
                    <div style="min-width:0; flex:1;">
                      <strong style="font-size:0.84rem; display:block;">${escapeHtml(tt('receipt.confirmTitle'))}</strong>
                      ${
                        r.confidenceNote
                          ? `<span class="hint-text" style="display:block; margin-top:2px;">${escapeHtml(r.confidenceNote)}</span>`
                          : `<span class="hint-text">${escapeHtml(tt('receipt.confirmSubDefault'))}</span>`
                      }
                    </div>
                    <button type="button" id="receipt-rescan-btn" class="tag-reset-btn">${escapeHtml(tt('receipt.btnRescan'))}</button>
                  </div>`
                : ''
            }

            <div class="field">
              <label for="rcp-title">${escapeHtml(tt('receipt.lblTitle'))}</label>
              <input id="rcp-title" class="input" type="text" required value="${escapeHtml(r.title)}" />
            </div>

            <div class="form-grid cols-2">
              <div class="field">
                <label for="rcp-amount">${escapeHtml(tt('receipt.lblAmount'))}</label>
                <input id="rcp-amount" class="input" type="number" min="0.01" step="any" required value="${r.amount || ''}" />
              </div>
              <div class="field">
                <label for="rcp-currency">${escapeHtml(tt('receipt.lblCurrency'))}</label>
                <select id="rcp-currency" class="select">
                  <option value="TRY" ${r.currency === 'TRY' ? 'selected' : ''}>${escapeHtml(tt('receipt.curTry'))}</option>
                  <option value="USD" ${r.currency === 'USD' ? 'selected' : ''}>${escapeHtml(tt('receipt.curUsd'))}</option>
                  <option value="EUR" ${r.currency === 'EUR' ? 'selected' : ''}>${escapeHtml(tt('receipt.curEur'))}</option>
                  <option value="RUB" ${r.currency === 'RUB' ? 'selected' : ''}>${escapeHtml(tt('receipt.curRub'))}</option>
                </select>
              </div>
            </div>

            <div class="form-grid cols-2">
              <div class="field">
                <label for="rcp-date">${escapeHtml(tt('receipt.lblDate'))}</label>
                <input id="rcp-date" class="input" type="date" required value="${escapeHtml(r.date)}" />
              </div>
              <div class="field">
                <label for="rcp-type">${escapeHtml(tt('receipt.lblType'))}</label>
                <select id="rcp-type" class="select">
                  <option value="expense" ${r.type === 'expense' ? 'selected' : ''}>${escapeHtml(tt('receipt.typeExpense'))}</option>
                  <option value="income" ${r.type === 'income' ? 'selected' : ''}>${escapeHtml(tt('receipt.typeIncome'))}</option>
                </select>
              </div>
            </div>

            <div class="form-grid cols-2">
              <div class="field" id="rcp-cat-wrap" style="${r.type === 'expense' ? '' : 'display:none;'}">
                <label for="rcp-cat">${escapeHtml(tt('receipt.lblCategory'))}</label>
                <select id="rcp-cat" class="select">${catOpts}</select>
              </div>
              <div class="field">
                <label for="rcp-account">${escapeHtml(tt('receipt.lblAccount'))}</label>
                <select id="rcp-account" class="select">${accOpts}</select>
              </div>
            </div>

            <div class="modal-actions">
              <button type="button" id="rcp-cancel-btn" class="btn btn-secondary">${escapeHtml(tt('receipt.btnCancel'))}</button>
              <button type="submit" class="btn btn-primary">${escapeHtml(tt('receipt.btnSubmit'))}</button>
            </div>
          </form>
        `;

        const typeSel = root.querySelector('#rcp-type');
        const catWrap = root.querySelector('#rcp-cat-wrap');
        typeSel.addEventListener('change', () => {
          catWrap.style.display = typeSel.value === 'expense' ? '' : 'none';
        });

        const rescanBtn = root.querySelector('#receipt-rescan-btn');
        if (rescanBtn) {
          rescanBtn.addEventListener('click', () => {
            modalState.step = 'pick';
            modalState.previewUrl = '';
            modalState.result = null;
            modalState.error = '';
            render(root, close);
          });
        }

        root.querySelector('#rcp-cancel-btn').addEventListener('click', close);
        root.querySelector('#receipt-confirm-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = root.querySelector('#rcp-title').value.trim();
          const rawAmt = parseFloat(root.querySelector('#rcp-amount').value);
          const cur = root.querySelector('#rcp-currency').value;
          const date = root.querySelector('#rcp-date').value || App.Utils.getTodayIso();
          const kind = typeSel.value;
          const categoryId = root.querySelector('#rcp-cat') ? root.querySelector('#rcp-cat').value : '';
          const accountId = root.querySelector('#rcp-account') ? root.querySelector('#rcp-account').value : '';
          if (!title || !(rawAmt > 0)) return;

          const curState = App.Store.getState();
          const amountTry = App.Utils.toTry(rawAmt, cur, curState.rates);

          if (kind === 'income') {
            if (curState.incomeMode === 'single') {
              App.Store.setIncomeMode('items');
            }
            const beforeIds = new Set((App.Store.getState().incomeItems || []).map((i) => i.id));
            App.Store.addIncomeItem({
              title,
              amountTry,
              amountType: 'fixed',
              frequency: 'once',
              dayOfMonth: Number(date.split('-')[2]) || new Date().getDate(),
              anchorDate: date,
              status: 'received',
              isPrimary: (App.Store.getState().incomeItems || []).length === 0,
              accountId,
            });
            const addedInc = (App.Store.getState().incomeItems || []).find((i) => !beforeIds.has(i.id));
            close();
            if (App.ThemeFx) App.ThemeFx.triggerSparkle();
            App.UI.showToast(
              tt('receipt.toastIncomeAdded', {
                amount: App.Utils.formatMoney(amountTry, App.Store.getState()),
                title,
              }),
              {
                actionLabel: tt('receipt.btnUndo'),
                duration: 5000,
                onAction: () => {
                  if (addedInc) App.Store.deleteIncomeItem(addedInc.id);
                  App.UI.showToast(tt('receipt.toastIncomeUndone'));
                },
              }
            );
          } else {
            App.Store.addExpense({
              title,
              amountTry,
              categoryId,
              date,
              note: tt('receipt.expenseNote'),
              status: 'paid',
              accountId,
            });
            const addedExp = (App.Store.getState().expenses || [])[0];
            close();
            if (App.ThemeFx) App.ThemeFx.triggerSparkle();
            App.UI.showToast(
              tt('receipt.toastExpenseAdded', {
                title,
                amount: App.Utils.formatMoney(amountTry, App.Store.getState()),
              }),
              {
                actionLabel: tt('receipt.btnUndo'),
                duration: 5000,
                onAction: () => {
                  if (addedExp) App.Store.deleteExpense(addedExp.id);
                  App.UI.showToast(tt('receipt.toastExpenseUndone'));
                },
              }
            );
          }
        });
        return;
      }

      // Adım 1: Görsel seç / sürükle-bırak / Ctrl+V yapıştır
      const cfg = latest.aiConfig || {};
      root.innerHTML = `
        <div class="form-grid" style="gap:10px;">
          <div class="stmt-privacy-note">
            ${tt('receipt.privacyNoteHtml', { model: escapeHtml(cfg.model || cfg.provider || 'AI') })}
          </div>

          <div id="receipt-dropzone" class="stmt-dropzone" tabindex="0" role="button">
            <div style="font-size:1.5rem;">📷</div>
            <div><strong>${tt('receipt.dropTitleHtml', { kbd: '<kbd class="cmd-kbd">Ctrl+V</kbd>' })}</strong></div>
            <div class="hint-text">${escapeHtml(tt('receipt.dropSub'))}</div>
            <input id="receipt-file-input" type="file" accept="image/*" style="display:none;" />
          </div>

          ${
            modalState.error
              ? `<div class="vault-inline-err">${escapeHtml(modalState.error)}</div>`
              : ''
          }

          <div class="modal-actions">
            <button type="button" id="receipt-close-btn" class="btn btn-secondary btn-sm">${escapeHtml(tt('receipt.btnClose'))}</button>
          </div>
        </div>
      `;

      const dropzone = root.querySelector('#receipt-dropzone');
      const fileInp = root.querySelector('#receipt-file-input');
      dropzone.addEventListener('click', () => fileInp.click());
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) processImageFile(f, root, close);
      });
      fileInp.addEventListener('change', () => {
        const f = fileInp.files && fileInp.files[0];
        if (f) processImageFile(f, root, close);
      });
      root.querySelector('#receipt-close-btn').addEventListener('click', close);
    }

    App.UI.openModal(
      tt('receipt.modalTitle'),
      '<div id="receipt-scanner-root"></div>',
      (root, close) => {
        const mount = root.querySelector('#receipt-scanner-root') || root;
        pasteHandler = (e) => {
          if (modalState.step === 'scanning') return;
          const items = e.clipboardData && e.clipboardData.items;
          if (!items) return;
          for (let i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.startsWith('image/')) {
              const blob = items[i].getAsFile();
              if (blob) {
                e.preventDefault();
                processImageFile(blob, mount, close);
                return;
              }
            }
          }
        };
        document.addEventListener('paste', pasteHandler);
        render(mount, close);
      },
      {
        onClose: () => {
          if (pasteHandler) {
            document.removeEventListener('paste', pasteHandler);
            pasteHandler = null;
          }
        },
      }
    );
  }

  App.Features = App.Features || {};
  App.Features.ReceiptScanner = {
    hasConfiguredByokKey,
    optimizeImageToJpeg,
    extractReceiptJson,
    openReceiptScannerModal,
  };
})(window);
