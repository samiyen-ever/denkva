/* ==========================================================================
   MaaşAkışı - Opsiyonel Modül: Hızlı Metin Yapıştırma (SMS / Ekstre Ayrıştırıcı)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const tCat = (c) => (c ? (App.I18n ? App.I18n.translateCategoryName(c) : c.name) : '');
  let lastRawText = '';

  function parseTurkishNumber(numStr) {
    let s = String(numStr || '').trim();
    // 1.245,50 -> 1245.50
    if (s.includes('.') && s.includes(',')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.includes(',')) {
      const parts = s.split(',');
      if (parts[1] && parts[1].length <= 2) {
        s = parts[0].replace(/\./g, '') + '.' + parts[1];
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (s.includes('.')) {
      const parts = s.split('.');
      if (parts[1] && parts[1].length === 3) {
        s = s.replace(/\./g, '');
      }
    }
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  function parsePastedText(text, rates) {
    const lines = String(text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const results = [];
    const amountRegex = /(?:(₺|\$|€|₽)\s*([0-9][0-9.,]*)|([0-9][0-9.,]*)\s*(TL|TRY|₺|USD|\$|EUR|€|RUB|₽))/gi;
    const knownBrands = App.Defaults.POPULAR_SUBSCRIPTIONS || [];

    lines.forEach((line) => {
      amountRegex.lastIndex = 0;
      const match = amountRegex.exec(line);
      if (!match) return;

      const rawSym = (match[1] || match[4] || 'TL').toUpperCase();
      const rawNum = match[2] || match[3];
      const numericVal = parseTurkishNumber(rawNum);
      if (!(numericVal > 0)) return;

      let currency = 'TRY';
      if (rawSym === '$' || rawSym === 'USD') currency = 'USD';
      else if (rawSym === '€' || rawSym === 'EUR') currency = 'EUR';
      else if (rawSym === '₽' || rawSym === 'RUB') currency = 'RUB';

      const amountTry = App.Utils.toTry(numericVal, currency, rates);

      // Popüler abonelik markası eşleşmesi var mı?
      const lower = line.toLowerCase();
      const matchedBrand = knownBrands.find((b) =>
        lower.includes(b.name.toLowerCase().split(' ')[0])
      );

      // Olası açıklama metnini temizle
      let guessTitle = '';
      if (matchedBrand) {
        guessTitle = matchedBrand.name;
      } else {
        const cleaned = line
          .replace(match[0], ' ')
          .replace(/\b\d{1,2}[./-]\d{1,2}([./-]\d{2,4})?\b/g, ' ')
          .replace(/\b(tarihinde|isyeri|işyerinde|harcama|yapildi|yapıldı|tutarinda|tutarında|kartinizla|kartınızla|ile|tl|try|usd|eur|rub|bankasi|bankası|sms)\b/gi, ' ')
          .replace(/[:;,*]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        guessTitle = cleaned.slice(0, 36) || tt('optPaste.defaultParsedTitle');
      }

      results.push({
        title: guessTitle,
        amountTry,
        isLikelySubscription: Boolean(matchedBrand) || /abonelik|yenileme|aylik|aylık|subscription|renewal|подписк|продлен/i.test(line),
        brandColor: matchedBrand ? matchedBrand.color : '#6366f1',
      });
    });

    return results;
  }

  function renderQuickPasteModule(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">${renderIcon('clipboard', 18)} ${escapeHtml(tt('optPaste.title'))}</h3>
          <p class="card-subtitle">${escapeHtml(tt('optPaste.sub'))}</p>
        </div>
      </div>

      <div class="field">
        <textarea
          id="qp-textarea"
          class="input"
          rows="3"
          style="height:auto; padding:10px 12px; resize:vertical;"
          placeholder="${escapeHtml(tt('optPaste.placeholder'))}"
        >${escapeHtml(lastRawText)}</textarea>
      </div>

      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; align-items:center; justify-content:space-between;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="chip" id="qp-sample-1">${escapeHtml(tt('optPaste.sample1Btn'))}</button>
          <button type="button" class="chip" id="qp-sample-2">${escapeHtml(tt('optPaste.sample2Btn'))}</button>
        </div>
        <button type="button" id="qp-parse-btn" class="btn btn-primary btn-sm">${escapeHtml(tt('optPaste.btnParse'))}</button>
      </div>

      <div id="qp-results" style="margin-top:14px;"></div>
    `;

    const textarea = container.querySelector('#qp-textarea');
    const resultsBox = container.querySelector('#qp-results');

    function runParse() {
      lastRawText = textarea.value;
      const items = parsePastedText(lastRawText, state.rates);
      if (!lastRawText.trim()) {
        resultsBox.innerHTML = '';
        return;
      }
      if (items.length === 0) {
        resultsBox.innerHTML = `<div class="hint-text">${escapeHtml(tt('optPaste.noAmountHint'))}</div>`;
        return;
      }

      const catOptions = state.categories
        .map((c) => `<option value="${c.id}">${escapeHtml(tCat(c))}</option>`)
        .join('');

      resultsBox.innerHTML = `
        <div class="list-stack">
          ${items
            .map(
              (item, idx) => `
            <div class="list-item" style="flex-direction:column; align-items:stretch; gap:10px;" data-qp-idx="${idx}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                <input type="text" class="input qp-title-inp" style="height:36px; flex:1; min-width:160px;" value="${escapeHtml(item.title)}" />
                <strong class="item-amount expense">${formatMoney(item.amountTry, state)}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                <select class="select qp-cat-sel" style="height:34px; width:auto; min-width:150px;">${catOptions}</select>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm qp-add-exp">
                    ${renderIcon('plus', 14)} ${escapeHtml(tt('optPaste.btnAddExp'))}
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm qp-add-sub">
                    ${renderIcon('repeat', 14)} ${escapeHtml(tt('optPaste.btnAddSub'))}
                  </button>
                </div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `;

      resultsBox.querySelectorAll('[data-qp-idx]').forEach((cardEl) => {
        const idx = Number(cardEl.dataset.qpIdx);
        const item = items[idx];

        cardEl.querySelector('.qp-add-exp').addEventListener('click', () => {
          const title = cardEl.querySelector('.qp-title-inp').value;
          const categoryId = cardEl.querySelector('.qp-cat-sel').value;
          App.Store.addExpense({
            title,
            amountTry: item.amountTry,
            categoryId,
            date: App.Utils.getTodayIso(),
            note: tt('optPaste.expenseNote'),
          });
          lastRawText = '';
          App.UI.showToast(tt('optPaste.toastExpAdded'));
        });

        cardEl.querySelector('.qp-add-sub').addEventListener('click', () => {
          const name = cardEl.querySelector('.qp-title-inp').value;
          App.Store.addSubscription({
            name,
            amountTry: item.amountTry,
            renewalDay: new Date().getDate(),
            active: true,
            color: item.brandColor,
          });
          lastRawText = '';
          App.UI.showToast(tt('optPaste.toastSubAdded'));
        });
      });
    }

    container.querySelector('#qp-sample-1').addEventListener('click', () => {
      textarea.value = tt('optPaste.sample1Text');
      runParse();
    });

    container.querySelector('#qp-sample-2').addEventListener('click', () => {
      textarea.value = tt('optPaste.sample2Text');
      runParse();
    });

    container.querySelector('#qp-parse-btn').addEventListener('click', runParse);
    if (lastRawText.trim()) runParse();
  }

  App.Features = App.Features || {};
  App.Features.QuickPasteModule = { renderQuickPasteModule };
})(window);
