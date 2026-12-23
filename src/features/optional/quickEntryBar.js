/* ==========================================================================
   MaaşAkışı - Hızlı & Tek Dokunuşlu Giriş Çubuğu (Kısa Metin + Sık Kullanılanlar)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  let selectedQuickTag = ''; // '' | 'tag_zorunlu' | 'tag_keyfi'
  let selectedQuickAccountId = ''; // '' | accountId

  const CATEGORY_KEYWORDS = [
    { catId: 'cat_market', words: ['market', 'migros', 'bim', 'a101', 'şok', 'sok', 'carrefour', 'manav', 'fırın', 'firin', 'ekmek', 'gıda', 'gida', 'süpermarket'] },
    { catId: 'cat_yemek', words: ['kahve', 'yemek', 'kafe', 'cafe', 'restoran', 'lokanta', 'döner', 'pizza', 'burger', 'çay', 'cay', 'simit', 'starbucks', 'tatlı'] },
    { catId: 'cat_kira', words: ['kira', 'aidat', 'ev', 'depozito'] },
    { catId: 'cat_fatura', words: ['fatura', 'elektrik', 'doğalgaz', 'dogalgaz', 'internet', 'telefon', 'su faturası', 'turkcell', 'vodafone', 'ttnet'] },
    { catId: 'cat_ulasim', words: ['ulaşım', 'ulasim', 'taksi', 'otobüs', 'metro', 'tramvay', 'marmaray', 'akbil', 'istanbulkart', 'yakıt', 'yakit', 'benzin', 'mazot', 'otopark'] },
    { catId: 'cat_saglik', words: ['eczane', 'ilaç', 'ilac', 'doktor', 'hastane', 'sağlık', 'saglik', 'diş'] },
    { catId: 'cat_eglence', words: ['sinema', 'konser', 'tiyatro', 'oyun', 'kitap', 'hobi', 'eğlence', 'eglence', 'spor'] },
    { catId: 'cat_birikim', words: ['birikim', 'yatırım', 'yatirim', 'altın', 'altin', 'döviz', 'doviz', 'fon', 'bes'] },
  ];

  function parseShortNumber(raw) {
    let s = String(raw || '').trim();
    if (s.includes('.') && s.includes(',')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.includes(',')) {
      const p = s.split(',');
      s = p[1] && p[1].length <= 2 ? p[0].replace(/\./g, '') + '.' + p[1] : s.replace(/,/g, '');
    } else if (s.includes('.')) {
      const p = s.split('.');
      if (p[1] && p[1].length === 3) s = s.replace(/\./g, '');
    }
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  function guessCategoryId(title, categories) {
    const lower = String(title || '').toLowerCase();
    for (let i = 0; i < CATEGORY_KEYWORDS.length; i++) {
      const grp = CATEGORY_KEYWORDS[i];
      if (grp.words.some((w) => lower.includes(w))) {
        if (categories.some((c) => c.id === grp.catId)) return grp.catId;
      }
    }
    const diger = categories.find((c) => c.id === 'cat_diger');
    return diger ? diger.id : categories[0].id;
  }

  function parseQuickLine(input, state) {
    const trimmed = String(input || '').trim();
    if (!trimmed) return null;

    const isIncome = trimmed.startsWith('+');
    const body = isIncome ? trimmed.slice(1).trim() : trimmed;

    // Toplama ifadesini veya tek sayıyı bul (ör. "market 450+180", "240 market", "kahve 95,50 TL")
    const exprMatch = body.match(/([0-9]+(?:[.,][0-9]+)?(?:\s*\+\s*[0-9]+(?:[.,][0-9]+)?)*)/);
    if (!exprMatch) return null;

    const parts = exprMatch[1].split('+').map((p) => parseShortNumber(p));
    const numericVal = parts.reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
    if (!(numericVal > 0)) return null;

    const titleRaw = body
      .replace(exprMatch[0], ' ')
      .replace(/\b(tl|try|₺|usd|\$|eur|€)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const title = titleRaw
      ? titleRaw.charAt(0).toUpperCase() + titleRaw.slice(1)
      : isIncome
      ? 'Hızlı Gelir'
      : 'Hızlı Harcama';

    const amountTry = App.Utils.toTry(numericVal, state.currency, state.rates);
    return {
      isIncome,
      title,
      amountTry,
      wasSumExpr: parts.length > 1,
      categoryId: isIncome ? null : guessCategoryId(title, state.categories),
    };
  }

  function getFrequentChips(state) {
    const map = {};
    (state.expenses || []).forEach((e) => {
      const amt = Number(e.amountTry) || 0;
      if (amt <= 0) return;
      const key = (e.title || '').trim().toLowerCase();
      if (!key) return;
      if (!map[key]) {
        map[key] = {
          title: e.title.trim(),
          amountTry: amt,
          categoryId: e.categoryId,
          tagId: e.tagId || '',
          count: 0,
        };
      }
      map[key].count += 1;
      map[key].amountTry = amt; // son tutarı kullan
    });

    return Object.values(map)
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }

  function renderQuickEntryBar(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const frequent = getFrequentChips(state);
    const accountsList = state.accounts || [];
    if (selectedQuickAccountId && !accountsList.some((a) => a.id === selectedQuickAccountId)) {
      selectedQuickAccountId = '';
    }
    const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
    const quickAccountSelectHtml =
      accountsList.length > 0
        ? `<select id="quick-entry-account" class="select quick-account-select" title="İsteğe bağlı Hesap / Kart seçin">
            <option value="">Hesap: Belirtilmedi</option>
            ${accountsList
              .map(
                (a) =>
                  `<option value="${a.id}" ${a.id === selectedQuickAccountId ? 'selected' : ''}>${accIcons[a.type] || '🏦'} ${escapeHtml(a.name)}</option>`
              )
              .join('')}
          </select>`
        : '';

    const chipsHtml =
      frequent.length > 0
        ? frequent
            .map(
              (f, idx) => `
            <button type="button" class="chip quick-repeat-chip" data-freq-idx="${idx}" title="Tek tıkla bugün ödendi olarak ekle">
              + ${escapeHtml(f.title)} · ${formatMoney(f.amountTry, state)}
            </button>
          `
            )
            .join('')
        : `
          <button type="button" class="chip" data-quick-sample="market 240">Örn: market 240</button>
          <button type="button" class="chip" data-quick-sample="kahve 95">Örn: kahve 95</button>
          <button type="button" class="chip" data-quick-sample="+ek iş 1500">Örn: +ek iş 1500</button>
        `;

    const hasByokKey = Boolean(state.aiConfig && String(state.aiConfig.apiKey || '').trim());
    const receiptBtnHtml = hasByokKey
      ? `<button
          type="button"
          id="quick-receipt-scan-btn"
          class="btn btn-secondary btn-sm"
          style="height:40px;"
          title="BYOK yapay zeka ile fiş veya dekont fotoğrafı oku"
        >
          📷 Fiş Oku
        </button>`
      : '';

    container.innerHTML = `
      <form id="quick-entry-form" class="quick-entry-row">
        <input
          id="quick-entry-input"
          class="input quick-entry-input"
          type="text"
          autocomplete="off"
          placeholder="Hızlı ekle (${currencyMeta.symbol}): market 240, migros 450+180 veya +gelir 1500"
        />
        <div class="quick-entry-controls">
          ${quickAccountSelectHtml}
          <button
            type="button"
            class="quick-tag-btn ${selectedQuickTag === 'tag_planli' ? 'active' : ''}"
            data-qtag="tag_planli"
            title="Planlı etiketi (isteğe bağlı)"
          >Planlı</button>
          <button
            type="button"
            class="quick-tag-btn ${selectedQuickTag === 'tag_keyfi' ? 'active' : ''}"
            data-qtag="tag_keyfi"
            title="Keyfi etiketi (isteğe bağlı)"
          >Keyfi</button>
          <button
            type="button"
            class="quick-tag-btn ${selectedQuickTag === 'tag_zorunlu' ? 'active' : ''}"
            data-qtag="tag_zorunlu"
            title="Zorunlu etiketi (isteğe bağlı)"
          >Zorunlu</button>
          <button type="submit" class="btn btn-primary btn-sm" style="height:40px;">
            ${renderIcon('plus', 15)} Ekle
          </button>
          <button
            type="button"
            id="quick-statement-import-btn"
            class="btn btn-secondary btn-sm"
            style="height:40px;"
            title="Banka ekstresi (.xlsx / .csv / metin) içe aktar"
          >
            📄 Ekstre Yükle
          </button>
          ${receiptBtnHtml}
        </div>
      </form>
      <div class="quick-chips-row">
        <span class="quick-chips-label">${frequent.length > 0 ? 'Tek tıkla:' : 'Dene:'}</span>
        ${chipsHtml}
      </div>
    `;

    const inputEl = container.querySelector('#quick-entry-input');
    const accSelEl = container.querySelector('#quick-entry-account');
    if (accSelEl) {
      accSelEl.addEventListener('change', () => {
        selectedQuickAccountId = accSelEl.value || '';
      });
    }

    const stmtBtn = container.querySelector('#quick-statement-import-btn');
    if (stmtBtn) {
      stmtBtn.addEventListener('click', () => {
        if (App.Features.StatementImport) {
          App.Features.StatementImport.openStatementImportModal();
        }
      });
    }

    const rcpBtn = container.querySelector('#quick-receipt-scan-btn');
    if (rcpBtn) {
      rcpBtn.addEventListener('click', () => {
        if (App.Features.ReceiptScanner) {
          App.Features.ReceiptScanner.openReceiptScannerModal();
        }
      });
    }

    container.querySelectorAll('[data-qtag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.qtag;
        selectedQuickTag = selectedQuickTag === t ? '' : t;
        renderQuickEntryBar(container);
      });
    });

    container.querySelector('#quick-entry-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const parsed = parseQuickLine(inputEl.value, state);
      if (!parsed) {
        App.UI.showToast('Lütfen bir ad ve tutar yazın (ör. "market 240").');
        return;
      }

      if (parsed.isIncome) {
        if (state.incomeMode === 'single') {
          App.Store.setIncomeMode('items');
        }
        App.Store.addIncomeItem({
          title: parsed.title,
          amountTry: parsed.amountTry,
          amountType: 'fixed',
          frequency: 'once',
          dayOfMonth: new Date().getDate(),
          anchorDate: App.Utils.getTodayIso(),
          status: 'received',
          isPrimary: state.incomeItems.length === 0,
          accountId: selectedQuickAccountId,
        });
        if (App.ThemeFx) App.ThemeFx.triggerSparkle();
        App.UI.showToast(`+${formatMoney(parsed.amountTry, state)} (${parsed.title}) alındı olarak eklendi!`);
      } else {
        App.Store.addExpense({
          title: parsed.title,
          amountTry: parsed.amountTry,
          categoryId: parsed.categoryId,
          date: App.Utils.getTodayIso(),
          tagId: selectedQuickTag,
          status: 'paid',
          accountId: selectedQuickAccountId,
        });
        if (App.ThemeFx) App.ThemeFx.triggerSparkle();
        const catName = App.Store.getCategoryById(parsed.categoryId).name;
        App.UI.showToast(`${parsed.title} (${formatMoney(parsed.amountTry, state)}) → ${catName}`);
      }
      inputEl.value = '';
    });

    container.querySelectorAll('[data-freq-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = frequent[Number(btn.dataset.freqIdx)];
        if (!item) return;
        App.Store.addExpense({
          title: item.title,
          amountTry: item.amountTry,
          categoryId: item.categoryId,
          date: App.Utils.getTodayIso(),
          tagId: item.tagId || selectedQuickTag,
          status: 'paid',
          accountId: selectedQuickAccountId,
        });
        if (App.ThemeFx) App.ThemeFx.triggerSparkle();
        App.UI.showToast(`${item.title} (${formatMoney(item.amountTry, state)}) tek tıkla eklendi!`);
      });
    });

    container.querySelectorAll('[data-quick-sample]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inputEl.value = btn.dataset.quickSample;
        inputEl.focus();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.QuickEntryBar = { renderQuickEntryBar, guessCategoryId };
})(window);
