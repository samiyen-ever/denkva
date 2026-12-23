/* ==========================================================================
   MaaşAkışı - Faz 12: BYOK Fiş & Dekont Okuyucu (Canvas 1280px JPEG 0.82)
   Kayıtlı BYOK API anahtarını kullanır; görsel kesinlikle localStorage'a yazılmaz.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const MAX_EDGE_PX = 1280;
  const JPEG_QUALITY = 0.82;

  function hasConfiguredByokKey(state) {
    const st = state || (App.Store ? App.Store.getState() : null);
    return Boolean(st && st.aiConfig && String(st.aiConfig.apiKey || '').trim());
  }

  function normTr(str) {
    return String(str || '').toLocaleLowerCase('tr-TR').trim();
  }

  // Görseli tarayıcıda HTML5 Canvas ile max 1280px kenar ve JPEG 0.82 kalitesine küçültür
  function optimizeImageToJpeg(fileOrBlob) {
    return new Promise((resolve, reject) => {
      if (!fileOrBlob || !String(fileOrBlob.type || '').startsWith('image/')) {
        reject(new Error('Lütfen geçerli bir görsel dosyası (PNG, JPG, WebP) seçin veya yapıştırın.'));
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
          reject(new Error('Görsel tarayıcıda işlenemedi.'));
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Görsel okunamadı; farklı bir fotoğraf deneyin.'));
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
      throw new Error('Modelden beklenen JSON formatı alınamadı. Lütfen tekrar deneyin.');
    }
    const obj = JSON.parse(cleaned.slice(start, end + 1));
    const type = obj.type === 'income' ? 'income' : 'expense';
    const rawNum =
      typeof obj.amount === 'number'
        ? obj.amount
        : parseFloat(String(obj.amount || '0').replace(/[^\d.,]/g, '').replace(',', '.'));
    const amount = Number.isFinite(rawNum) && rawNum > 0 ? Math.round(rawNum * 100) / 100 : 0;
    const rawCur = String(obj.currency || 'TRY').toUpperCase();
    const currency = ['TRY', 'USD', 'EUR'].includes(rawCur) ? rawCur : 'TRY';
    const dateOk = typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date.trim());
    return {
      type,
      title: String(obj.title || '').trim() || (type === 'income' ? 'Dekont Geliri' : 'Fiş Harcaması'),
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
      const exact = list.find((c) => normTr(c.name) === q);
      if (exact) return exact.id;
      const partial = list.find((c) => normTr(c.name).includes(q) || q.includes(normTr(c.name)));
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
      App.UI.showToast('Fiş/dekont okuyucu için önce ✨ Asistan içinden kendi API anahtarını eklemelisin.');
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
        const catNames = (latest.categories || []).map((c) => c.name).join(', ');
        const accNames = (latest.accounts || []).map((a) => a.name).join(', ');
        const todayIso = App.Utils.getTodayIso();

        const systemPrompt =
          'Sen Türkçe fiş, fatura ve banka dekontu okuyan bir finans asistanısın. SADECE geçerli tek bir JSON nesnesi döndür; açıklama veya markdown yazma.';
        const userPrompt = [
          'Bu fiş veya banka dekontu görselinden işlem bilgilerini ayıkla ve YALNIZCA şu JSON şemasıyla yanıt ver:',
          '{"type":"expense"|"income","title":"kısa işletme veya işlem adı","amount":123.45,"currency":"TRY"|"USD"|"EUR","date":"YYYY-MM-DD","category":"mevcut listeden en uygun kategori","accountHint":"eşleşiyorsa hesap/kart adı yoksa boş string","confidenceNote":"varsa kısa Türkçe not (ör. tutar net okundu veya tarih tahmini)"}',
          `Bugünün tarihi: ${todayIso}. Görselde tarih okunamıyorsa bugünü yaz.`,
          `Mevcut kategoriler: ${catNames || 'Diğer'}.`,
          accNames ? `Mevcut hesap/kartlar: ${accNames}.` : 'Kayıtlı hesap/kart yok; accountHint boş bırak.',
          'Gelen havale/EFT/maaş/iade ise type="income", alışveriş/fatura/ödeme ise type="expense" olsun.',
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
        modalState.error = (err && err.message) || 'Fiş okunurken beklenmeyen bir hata oluştu.';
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
                    <img src="${modalState.previewUrl}" alt="Fiş önizleme" class="receipt-preview-img" />
                    <span class="hint-text">${escapeHtml(modalState.sizeLabel)} · Cihazda küçültüldü</span>
                  </div>`
                : ''
            }
            <div class="receipt-scanning-box">
              <strong>📷 Fiş / dekont okunuyor...</strong>
              <span class="hint-text">Seçili BYOK modelinle başlık, tutar, tarih ve kategori ayıklanıyor. Görsel cihazına kaydedilmez.</span>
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
              `<option value="${c.id}" ${c.id === r.categoryId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
          )
          .join('');
        const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
        const accOpts =
          '<option value="">Belirtilmedi (Sadece bütçe kaydı)</option>' +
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
                    <img src="${modalState.previewUrl}" alt="Fiş önizleme" class="receipt-preview-img sm" />
                    <div style="min-width:0; flex:1;">
                      <strong style="font-size:0.84rem; display:block;">Okunan Bilgileri Kontrol Et</strong>
                      ${
                        r.confidenceNote
                          ? `<span class="hint-text" style="display:block; margin-top:2px;">${escapeHtml(r.confidenceNote)}</span>`
                          : '<span class="hint-text">Gerekirse alanları düzenleyip onaylayabilirsin.</span>'
                      }
                    </div>
                    <button type="button" id="receipt-rescan-btn" class="tag-reset-btn">Yeni Görsel</button>
                  </div>`
                : ''
            }

            <div class="field">
              <label for="rcp-title">Başlık</label>
              <input id="rcp-title" class="input" type="text" required value="${escapeHtml(r.title)}" />
            </div>

            <div class="form-grid cols-2">
              <div class="field">
                <label for="rcp-amount">Tutar</label>
                <input id="rcp-amount" class="input" type="number" min="0.01" step="any" required value="${r.amount || ''}" />
              </div>
              <div class="field">
                <label for="rcp-currency">Para Birimi</label>
                <select id="rcp-currency" class="select">
                  <option value="TRY" ${r.currency === 'TRY' ? 'selected' : ''}>TL (₺)</option>
                  <option value="USD" ${r.currency === 'USD' ? 'selected' : ''}>USD ($)</option>
                  <option value="EUR" ${r.currency === 'EUR' ? 'selected' : ''}>EUR (€)</option>
                </select>
              </div>
            </div>

            <div class="form-grid cols-2">
              <div class="field">
                <label for="rcp-date">Tarih</label>
                <input id="rcp-date" class="input" type="date" required value="${escapeHtml(r.date)}" />
              </div>
              <div class="field">
                <label for="rcp-type">Tür</label>
                <select id="rcp-type" class="select">
                  <option value="expense" ${r.type === 'expense' ? 'selected' : ''}>Gider</option>
                  <option value="income" ${r.type === 'income' ? 'selected' : ''}>Gelir</option>
                </select>
              </div>
            </div>

            <div class="form-grid cols-2">
              <div class="field" id="rcp-cat-wrap" style="${r.type === 'expense' ? '' : 'display:none;'}">
                <label for="rcp-cat">Kategori</label>
                <select id="rcp-cat" class="select">${catOpts}</select>
              </div>
              <div class="field">
                <label for="rcp-account">Hesap / Kart (İsteğe bağlı)</label>
                <select id="rcp-account" class="select">${accOpts}</select>
              </div>
            </div>

            <div class="modal-actions">
              <button type="button" id="rcp-cancel-btn" class="btn btn-secondary">Vazgeç</button>
              <button type="submit" class="btn btn-primary">✓ Kaydı Ekle</button>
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
            App.UI.showToast(`📷 +${App.Utils.formatMoney(amountTry, App.Store.getState())} (${title}) eklendi.`, {
              actionLabel: 'Geri Al',
              duration: 5000,
              onAction: () => {
                if (addedInc) App.Store.deleteIncomeItem(addedInc.id);
                App.UI.showToast('Dekont kaydı geri alındı.');
              },
            });
          } else {
            App.Store.addExpense({
              title,
              amountTry,
              categoryId,
              date,
              note: 'Fiş / dekont tarama',
              status: 'paid',
              accountId,
            });
            const addedExp = (App.Store.getState().expenses || [])[0];
            close();
            if (App.ThemeFx) App.ThemeFx.triggerSparkle();
            App.UI.showToast(`📷 ${title} (${App.Utils.formatMoney(amountTry, App.Store.getState())}) eklendi.`, {
              actionLabel: 'Geri Al',
              duration: 5000,
              onAction: () => {
                if (addedExp) App.Store.deleteExpense(addedExp.id);
                App.UI.showToast('Fiş kaydı geri alındı.');
              },
            });
          }
        });
        return;
      }

      // Adım 1: Görsel seç / sürükle-bırak / Ctrl+V yapıştır
      const cfg = latest.aiConfig || {};
      root.innerHTML = `
        <div class="form-grid" style="gap:10px;">
          <div class="stmt-privacy-note">
            📷 Görsel tarayıcıda <strong>1280px JPEG</strong> olarak küçültülür, yalnızca kendi BYOK modeline (${escapeHtml(cfg.model || cfg.provider || 'AI')}) gönderilir ve <strong>localStorage'a kaydedilmez</strong>.
          </div>

          <div id="receipt-dropzone" class="stmt-dropzone" tabindex="0" role="button">
            <div style="font-size:1.5rem;">📷</div>
            <div><strong>Fiş veya dekont fotoğrafı seçin, buraya bırakın ya da <kbd class="cmd-kbd">Ctrl+V</kbd> ile yapıştırın</strong></div>
            <div class="hint-text">Desteklenen: PNG, JPG, WebP · Mobil bankacılık ekran görüntüsü yapıştırmak için çok pratik</div>
            <input id="receipt-file-input" type="file" accept="image/*" style="display:none;" />
          </div>

          ${
            modalState.error
              ? `<div class="vault-inline-err">${escapeHtml(modalState.error)}</div>`
              : ''
          }

          <div class="modal-actions">
            <button type="button" id="receipt-close-btn" class="btn btn-secondary btn-sm">Kapat</button>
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
      '📷 Fiş & Dekont Oku (BYOK)',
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
