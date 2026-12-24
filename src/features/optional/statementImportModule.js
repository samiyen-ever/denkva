/* ==========================================================================
   MaaşAkışı - %100 Yerel Banka Ekstresi İçe Aktarım (.xlsx / .csv / .tsv / Metin)
   Dosyalar hiçbir sunucuya gönderilmez; mevcut lazy-load exceljs ile yerel işlenir.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const TR_CATEGORY_RULES = [
    {
      catId: 'cat_market',
      nameMatch: /market|gıda|gida/i,
      words: [
        'migros', 'bim', 'bİm', 'a101', 'şok', 'sok market', 'carrefour', 'file market',
        'macrocenter', 'getir', 'getirbüyük', 'getirbuyuk', 'hakmar', 'onur market',
        'çağrı market', 'manav', 'kasap', 'fırın', 'firin', 'bakkal', 'süpermarket', 'supermarket', 'market',
      ],
    },
    {
      catId: 'cat_yemek',
      nameMatch: /yeme|içme|yemek/i,
      words: [
        'yemeksepeti', 'trendyol yemek', 'getir yemek', 'getiryemek', 'starbucks', 'kahve',
        'espresso', 'cafe', 'kafe', 'restoran', 'restaurant', 'lokanta', 'burger', 'pizza',
        'döner', 'doner', 'kebap', 'mcdonald', 'popeyes', 'dominos', 'simit', 'pastane', 'tatlı',
      ],
    },
    {
      catId: 'cat_fatura',
      nameMatch: /fatura/i,
      words: [
        'turkcell', 'vodafone', 'türk telekom', 'turk telekom', 'ttnet', 'superonline', 'turknet',
        'igdaş', 'igdas', 'iski', 'aski', 'izsu', 'bedaş', 'bedas', 'ayedaş', 'ayedas', 'enerjisa',
        'ck boğaziçi', 'elektrik', 'doğalgaz', 'dogalgaz', 'su faturası', 'su faturasi', 'fatura', 'internet',
      ],
    },
    {
      catId: 'cat_ulasim',
      nameMatch: /ulaşım|ulasim/i,
      words: [
        'opet', 'shell', 'petrol ofisi', 'bp ', 'total', 'aytemiz', 'akaryakıt', 'akaryakit',
        'benzin', 'mazot', 'istanbulkart', 'kentkart', 'ankarakart', 'martı', 'marti', 'uber',
        'bitaksi', 'taksi', 'thy', 'turkish airlines', 'pegasus', 'ajet', 'hgs', 'ogs', 'otopark', 'metro',
      ],
    },
    {
      catId: 'cat_saglik',
      nameMatch: /sağlık|saglik/i,
      words: ['eczane', 'hastane', 'klinik', 'doktor', 'diş', 'optik', 'sağlık', 'saglik', 'medikal', 'acıbadem', 'memorial'],
    },
    {
      catId: 'cat_kira',
      nameMatch: /kira|ev/i,
      words: ['kira', 'aidat', 'apartman', 'site yönetimi', 'site yonetimi', 'ikea', 'koçtaş', 'koctas', 'bauhaus'],
    },
    {
      catId: 'cat_eglence',
      nameMatch: /eğlence|eglence|hobi/i,
      words: [
        'netflix', 'spotify', 'youtube', 'disney', 'amazon prime', 'blutv', 'exxen', 'gain',
        'apple.com', 'google play', 'steam', 'playstation', 'sinema', 'biletix', 'passo',
        'trendyol', 'hepsiburada', 'amazon', 'n11', 'lc waikiki', 'zara', 'decathlon', 'd&r',
      ],
    },
    {
      catId: 'cat_birikim',
      nameMatch: /birikim/i,
      words: ['birikim', 'yatırım', 'yatirim', 'altın', 'altin', 'döviz', 'doviz', 'bes ', 'fon alım'],
    },
  ];

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getLocale = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');
  const tCat = (c) => (c ? (App.I18n ? App.I18n.translateCategoryName(c) : c.name) : '');

  function normalizeText(str) {
    return String(str || '')
      .toLocaleLowerCase(getLocale())
      .replace(/\s+/g, ' ')
      .trim();
  }

  function matchCategoryId(description, categories) {
    const norm = normalizeText(description);
    for (let i = 0; i < TR_CATEGORY_RULES.length; i++) {
      const rule = TR_CATEGORY_RULES[i];
      if (rule.words.some((w) => norm.includes(w))) {
        const byId = categories.find((c) => c.id === rule.catId);
        if (byId) return byId.id;
        const byName = categories.find((c) => rule.nameMatch.test(c.name || ''));
        if (byName) return byName.id;
      }
    }
    const diger = categories.find((c) => c.id === 'cat_diger');
    return diger ? diger.id : categories[0].id;
  }

  // Ekstre satırındaki para birimi sembol/kodunu algılar (varsayılan TRY — görünüm USD/EUR olsa da TL ekstresini çarpmaz)
  function detectRowCurrency(rawCell) {
    const s = String(rawCell || '');
    if (/(?:\bUSD\b|\$)/i.test(s)) return 'USD';
    if (/(?:\bEUR\b|€)/i.test(s)) return 'EUR';
    return 'TRY';
  }

  // Türkçe ve uluslararası sayı biçimlerini (ör. -1.250,50 TL, (450,00), +2.500,00) gerçek sayıya çevirir
  function parseTrAmount(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (raw == null) return NaN;
    let s = String(raw).trim();
    if (!s) return NaN;

    let neg = false;
    if (/^\(.*\)$/.test(s)) {
      neg = true;
      s = s.slice(1, -1).trim();
    }
    if (s.startsWith('-')) {
      neg = true;
      s = s.slice(1).trim();
    } else if (s.startsWith('+')) {
      s = s.slice(1).trim();
    }
    if (/\b(borç|borc|çıkış|cikis|dr)\b/i.test(s) || /-$/.test(s)) {
      neg = true;
    }

    s = s.replace(/(TL|TRY|₺|USD|\$|EUR|€|borç|borc|alacak|dr|cr|\s)/gi, '').replace(/-$/, '');
    if (!s) return NaN;

    if (s.includes('.') && s.includes(',')) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (s.includes(',')) {
      const parts = s.split(',');
      if (parts.length === 2 && parts[1].length <= 2) {
        s = parts[0].replace(/\./g, '') + '.' + parts[1];
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (s.includes('.')) {
      const parts = s.split('.');
      if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
        s = s.replace(/\./g, '');
      }
    }

    const num = parseFloat(s);
    if (!Number.isFinite(num)) return NaN;
    return neg ? -Math.abs(num) : num;
  }

  function toIsoYmd(y, m, d) {
    if (!(y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function parseTrDate(raw) {
    if (raw instanceof Date && !isNaN(raw.getTime())) {
      return toIsoYmd(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
    }
    if (typeof raw === 'number' && raw > 35000 && raw < 60000) {
      // Excel seri tarih
      const epoch = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
      return toIsoYmd(epoch.getUTCFullYear(), epoch.getUTCMonth() + 1, epoch.getUTCDate());
    }
    const s = String(raw || '').trim();
    if (!s) return null;

    // YYYY-MM-DD
    const isoM = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (isoM) return toIsoYmd(Number(isoM[1]), Number(isoM[2]), Number(isoM[3]));

    // DD.MM.YYYY veya DD/MM/YYYY veya DD.MM.YY
    const dmyM = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
    if (dmyM) {
      let yy = Number(dmyM[3]);
      if (yy < 100) yy += 2000;
      return toIsoYmd(yy, Number(dmyM[2]), Number(dmyM[1]));
    }

    // DD.MM (yıl yoksa bu yıl)
    const dmM = s.match(/^(\d{1,2})[./-](\d{1,2})$/);
    if (dmM) {
      return toIsoYmd(new Date().getFullYear(), Number(dmM[2]), Number(dmM[1]));
    }
    return null;
  }

  // UTF-8 dene, bozuksa Türkçe Windows-1254'e düş
  function decodeTextBuffer(arrayBuffer) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(arrayBuffer);
    } catch (e) {
      try {
        return new TextDecoder('windows-1254').decode(arrayBuffer);
      } catch (e2) {
        return new TextDecoder('utf-8').decode(arrayBuffer);
      }
    }
  }

  function detectDelimiter(text) {
    const sampleLines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 20);
    const scores = { ';': 0, '\t': 0, ',': 0 };
    sampleLines.forEach((line) => {
      scores[';'] += (line.match(/;/g) || []).length;
      scores['\t'] += (line.match(/\t/g) || []).length;
      scores[','] += (line.match(/,/g) || []).length;
    });
    if (scores[';'] >= scores['\t'] && scores[';'] >= scores[','] && scores[';'] > 0) return ';';
    if (scores['\t'] >= scores[','] && scores['\t'] > 0) return '\t';
    return ',';
  }

  function parseCsvToGrid(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const delim = detectDelimiter(clean);
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && clean[i + 1] === '\n') i++;
        row.push(field.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
    return rows;
  }

  function unwrapExcelValue(v) {
    if (v == null) return '';
    if (v instanceof Date) return v;
    if (typeof v === 'object') {
      if (v.result !== undefined) return v.result;
      if (Array.isArray(v.richText)) return v.richText.map((t) => t.text || '').join('');
      if (v.text !== undefined) return v.text;
    }
    return v;
  }

  async function parseXlsxToGrid(arrayBuffer) {
    if (!App.ExcelExport || !App.ExcelExport.ensureExcelJs) {
      throw new Error(tt('stmt.errNoExcelJs'));
    }
    await App.ExcelExport.ensureExcelJs();
    const wb = new global.ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new Error(tt('stmt.errNoWorksheet'));
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const arr = [];
      const maxCol = Math.min(row.cellCount || 20, 30);
      for (let c = 1; c <= maxCol; c++) {
        arr.push(unwrapExcelValue(row.getCell(c).value));
      }
      if (arr.some((x) => String(x || '').trim() !== '')) {
        rows.push(arr);
      }
    });
    return rows;
  }

  // Türk banka ekstrelerinde ilk 15 satırdaki özet/şube bilgilerini atlayıp gerçek başlık satırını bulur
  function detectHeaderAndColumns(grid) {
    const scanLimit = Math.min(15, grid.length);
    const dateRe = /^(tarih|işlem tarihi|islem tarihi|valör|valor|hareket tarihi|date|gün|gun)/i;
    const descRe = /(açıklama|aciklama|işlem|islem|detay|hareket|işyeri|isyeri|alıcı|alici|description|not)/i;
    const amountRe = /(tutar|miktar|amount|meblağ|meblag)/i;
    const debitRe = /(borç|borc|giden|çıkış|cikis|harcama|debit)/i;
    const creditRe = /(alacak|gelen|giriş|giris|credit)/i;
    const dirRe = /(borç\/alacak|b\/a|yön|yon|tip|tür|tur|işlem tipi)/i;

    for (let r = 0; r < scanLimit; r++) {
      const cells = (grid[r] || []).map((c) => normalizeText(c));
      let dateCol = -1;
      let descCol = -1;
      let amountCol = -1;
      let debitCol = -1;
      let creditCol = -1;
      let dirCol = -1;

      cells.forEach((txt, idx) => {
        if (!txt) return;
        if (dateCol === -1 && dateRe.test(txt)) dateCol = idx;
        else if (descCol === -1 && descRe.test(txt) && !amountRe.test(txt) && !dateRe.test(txt)) descCol = idx;
        else if (debitCol === -1 && debitRe.test(txt) && !creditRe.test(txt)) debitCol = idx;
        else if (creditCol === -1 && creditRe.test(txt) && !debitRe.test(txt)) creditCol = idx;
        else if (dirCol === -1 && dirRe.test(txt)) dirCol = idx;
        else if (amountCol === -1 && amountRe.test(txt)) amountCol = idx;
      });

      const hasMoney = amountCol !== -1 || debitCol !== -1 || creditCol !== -1;
      if (dateCol !== -1 && hasMoney) {
        return {
          found: true,
          headerRow: r,
          dateCol,
          descCol: descCol !== -1 ? descCol : dateCol === 0 ? 1 : 0,
          amountCol,
          debitCol,
          creditCol,
          dirCol,
        };
      }
    }

    return { found: false, headerRow: 0, dateCol: 0, descCol: 1, amountCol: 2, debitCol: -1, creditCol: -1, dirCol: -1 };
  }

  function isSimilarDescription(a, b) {
    const na = normalizeText(a).replace(/[^a-z0-9ğüşöçı\s]/gi, '');
    const nb = normalizeText(b).replace(/[^a-z0-9ğüşöçı\s]/gi, '');
    if (!na || !nb) return false;
    if (na === nb || na.includes(nb) || nb.includes(na)) return true;
    const wordsA = na.split(' ').filter((w) => w.length >= 3);
    const wordsB = nb.split(' ').filter((w) => w.length >= 3);
    return wordsA.some((w) => wordsB.includes(w));
  }

  function checkDuplicate(candidate, state) {
    const tol = 0.05;
    if (candidate.kind === 'expense') {
      return (state.expenses || []).some(
        (e) =>
          e.date === candidate.date &&
          Math.abs((Number(e.amountTry) || 0) - candidate.amountTry) <= tol &&
          isSimilarDescription(e.title, candidate.title)
      );
    }
    return (state.incomeItems || []).some(
      (i) =>
        (i.anchorDate === candidate.date || !i.anchorDate) &&
        Math.abs((Number(i.amountTry) || 0) - candidate.amountTry) <= tol &&
        isSimilarDescription(i.title, candidate.title)
    );
  }

  function extractRowsFromGrid(grid, colMap, state) {
    const rows = [];
    const startRow = colMap.found ? colMap.headerRow + 1 : 0;

    for (let r = startRow; r < grid.length; r++) {
      const cells = grid[r] || [];
      const dateIso = parseTrDate(cells[colMap.dateCol]);
      if (!dateIso) continue;

      let signedAmt = NaN;
      let forcedKind = null;

      if (colMap.debitCol !== -1 || colMap.creditCol !== -1) {
        const deb = colMap.debitCol !== -1 ? parseTrAmount(cells[colMap.debitCol]) : NaN;
        const cred = colMap.creditCol !== -1 ? parseTrAmount(cells[colMap.creditCol]) : NaN;
        if (Number.isFinite(cred) && Math.abs(cred) > 0) {
          signedAmt = Math.abs(cred);
          forcedKind = 'income';
        } else if (Number.isFinite(deb) && Math.abs(deb) > 0) {
          signedAmt = -Math.abs(deb);
          forcedKind = 'expense';
        }
      }

      if (!Number.isFinite(signedAmt) && colMap.amountCol !== -1) {
        signedAmt = parseTrAmount(cells[colMap.amountCol]);
        if (colMap.dirCol !== -1) {
          const dirTxt = normalizeText(cells[colMap.dirCol]);
          if (/^(a|alacak|giriş|giris|gelen|\+)$/i.test(dirTxt)) forcedKind = 'income';
          else if (/^(b|borç|borc|çıkış|cikis|giden|-)$/i.test(dirTxt)) forcedKind = 'expense';
        }
      }

      if (!Number.isFinite(signedAmt) || Math.abs(signedAmt) <= 0) continue;

      const rawDesc = String(cells[colMap.descCol] || '').trim().replace(/\s+/g, ' ');
      const title = rawDesc ? rawDesc.slice(0, 64) : signedAmt > 0 ? tt('stmt.defaultIncomeTitle') : tt('stmt.defaultExpenseTitle');
      const normDesc = normalizeText(title);
      const looksIncomeWord = /\b(maaş|maas|gelir|gelen havale|gelen eft|iade|prim|bonus|temettü)\b/i.test(normDesc);

      let kind = forcedKind;
      if (!kind) {
        if (signedAmt < 0) kind = 'expense';
        else if (looksIncomeWord) kind = 'income';
        else {
          // Pozitif tutarlı kart ekstrelerinde harcamalar genelde + yazılır; açıklama gelir değilse gider say
          kind = 'expense';
        }
      }

      const rawAmtCell =
        colMap.debitCol !== -1 && Number.isFinite(parseTrAmount(cells[colMap.debitCol]))
          ? cells[colMap.debitCol]
          : colMap.creditCol !== -1 && Number.isFinite(parseTrAmount(cells[colMap.creditCol]))
          ? cells[colMap.creditCol]
          : colMap.amountCol !== -1
          ? cells[colMap.amountCol]
          : '';
      const rowCurrency = detectRowCurrency(rawAmtCell || rawDesc);
      const absDisplay = Math.abs(signedAmt);
      const amountTry = App.Utils.toTry(absDisplay, rowCurrency, state.rates);
      const categoryId = kind === 'expense' ? matchCategoryId(title, state.categories) : '';
      const candidate = {
        id: 'imp_' + r + '_' + Math.random().toString(36).slice(2, 6),
        date: dateIso,
        title,
        kind,
        categoryId,
        amountTry,
        isDuplicate: false,
        selected: true,
      };
      candidate.isDuplicate = checkDuplicate(candidate, state);
      candidate.selected = !candidate.isDuplicate;
      rows.push(candidate);
    }

    return rows;
  }

  // Tab 2: PDF / Mobil bankacılıktan kopyalanan çok satırlı ekstre metnini yerel ayıklar
  function extractRowsFromPastedText(rawText, state) {
    const todayIso = App.Utils.getTodayIso();
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = [];

    lines.forEach((line, idx) => {
      const dateMatch = line.match(/\b(\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?|\d{4}-\d{2}-\d{2})\b/);
      const dateIso = dateMatch ? parseTrDate(dateMatch[1]) || todayIso : todayIso;
      const withoutDate = dateMatch ? line.replace(dateMatch[0], ' ') : line;

      const amtMatches = [...withoutDate.matchAll(/([+-]?\s*(?:₺|\$|€)?\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?\s*(?:TL|TRY|₺|USD|\$|EUR|€)?|[+-]?\s*\d+(?:[.,]\d{1,2})?\s*(?:TL|TRY|₺|USD|\$|EUR|€)?)/gi)];
      if (amtMatches.length === 0) return;

      // Ekstre satırlarında tutar genellikle sondadır (bakiye sütunu varsa sondan önceki de olabilir; son geçerli sayıyı al)
      let picked = null;
      for (let i = amtMatches.length - 1; i >= 0; i--) {
        const raw = amtMatches[i][0].trim();
        const n = parseTrAmount(raw);
        if (Number.isFinite(n) && Math.abs(n) > 0) {
          picked = { raw, val: n };
          break;
        }
      }
      if (!picked) return;

      const descRaw = withoutDate
        .replace(picked.raw, ' ')
        .replace(/^[+-]\s*/, '')
        .replace(/\b(tl|try|usd|eur)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const title = descRaw ? descRaw.slice(0, 64) : tt('stmt.defaultPastedTitle');

      const norm = normalizeText(line);
      const isIncome =
        picked.raw.trim().startsWith('+') ||
        /\b(maaş|maas|gelen havale|gelen eft|iade|alacak|prim|gelir)\b/i.test(norm);
      const kind = isIncome && !picked.raw.trim().startsWith('-') ? 'income' : 'expense';
      const rowCurrency = detectRowCurrency(picked.raw);
      const amountTry = App.Utils.toTry(Math.abs(picked.val), rowCurrency, state.rates);
      const categoryId = kind === 'expense' ? matchCategoryId(title, state.categories) : '';

      const candidate = {
        id: 'pst_' + idx + '_' + Math.random().toString(36).slice(2, 6),
        date: dateIso,
        title,
        kind,
        categoryId,
        amountTry,
        isDuplicate: false,
        selected: true,
      };
      candidate.isDuplicate = checkDuplicate(candidate, state);
      candidate.selected = !candidate.isDuplicate;
      rows.push(candidate);
    });

    return rows;
  }

  function openStatementImportModal() {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;

    const modalState = {
      tab: 'file', // 'file' | 'paste'
      fileName: '',
      grid: [],
      colMap: null,
      needsManualMap: false,
      rows: [],
      error: '',
      loading: false,
      pasteDraft: '',
    };

    function render(root, close) {
      const latestState = App.Store.getState();
      const selExpenses = modalState.rows.filter((r) => r.selected && r.kind === 'expense').length;
      const selIncomes = modalState.rows.filter((r) => r.selected && r.kind === 'income').length;
      const dupCount = modalState.rows.filter((r) => r.isDuplicate).length;
      const totalSelected = selExpenses + selIncomes;

      let manualMapperHtml = '';
      if (modalState.needsManualMap && modalState.grid.length > 0) {
        const sampleRow = modalState.grid[0] || [];
        const colOpts = (selectedIdx) =>
          sampleRow
            .map(
              (cell, idx) =>
                `<option value="${idx}" ${idx === selectedIdx ? 'selected' : ''}>${escapeHtml(tt('stmt.colOption', { num: idx + 1, sample: String(cell || '').slice(0, 22) }))}</option>`
            )
            .join('');
        manualMapperHtml = `
          <div class="stmt-manual-map">
            <div style="font-size:0.8rem; font-weight:700; margin-bottom:6px;">${escapeHtml(tt('stmt.manualMapHint'))}</div>
            <div class="form-grid cols-3">
              <div class="field"><label>${escapeHtml(tt('stmt.lblDate'))}</label><select id="stmt-col-date" class="select" style="height:34px;">${colOpts(modalState.colMap.dateCol)}</select></div>
              <div class="field"><label>${escapeHtml(tt('stmt.lblDesc'))}</label><select id="stmt-col-desc" class="select" style="height:34px;">${colOpts(modalState.colMap.descCol)}</select></div>
              <div class="field"><label>${escapeHtml(tt('stmt.lblAmount'))}</label><select id="stmt-col-amt" class="select" style="height:34px;">${colOpts(modalState.colMap.amountCol)}</select></div>
            </div>
          </div>
        `;
      }

      const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
      const stmtAccounts = latestState.accounts || [];
      if (modalState.accountId && !stmtAccounts.some((a) => a.id === modalState.accountId)) {
        modalState.accountId = '';
      }
      const stmtAccountBarHtml =
        stmtAccounts.length > 0
          ? `<div class="field" style="gap:4px;">
              <label for="stmt-account-sel" style="font-size:0.78rem;">${escapeHtml(tt('stmt.lblAccount'))}</label>
              <select id="stmt-account-sel" class="select" style="height:36px;">
                <option value="">${escapeHtml(tt('stmt.accountNone'))}</option>
                ${stmtAccounts
                  .map(
                    (a) =>
                      `<option value="${a.id}" ${a.id === (modalState.accountId || '') ? 'selected' : ''}>${accIcons[a.type] || '🏦'} ${escapeHtml(a.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>`
          : '';

      const previewHtml =
        modalState.rows.length > 0
          ? `
            ${stmtAccountBarHtml}
            <div class="stmt-summary-bar">
              <span>${tt('stmt.summaryCountsHtml', { exp: selExpenses, inc: selIncomes })}${dupCount > 0 ? ` · <span style="color:var(--warning);">${escapeHtml(tt('stmt.summaryDup', { count: dupCount }))}</span>` : ''}</span>
              <div style="display:flex; gap:8px;">
                <button type="button" id="stmt-sel-all" class="tag-reset-btn">${escapeHtml(tt('stmt.btnSelectAll'))}</button>
                <button type="button" id="stmt-sel-none" class="tag-reset-btn">${escapeHtml(tt('stmt.btnClear'))}</button>
              </div>
            </div>

            <div class="stmt-preview-list">
              ${modalState.rows
                .map((row, idx) => {
                  const catOpts = latestState.categories
                    .map(
                      (c) =>
                        `<option value="${c.id}" ${c.id === row.categoryId ? 'selected' : ''}>${escapeHtml(tCat(c))}</option>`
                    )
                    .join('');
                  return `
                    <div class="stmt-row ${row.selected ? '' : 'unchecked'} ${row.isDuplicate ? 'is-dup' : ''}">
                      <input type="checkbox" class="stmt-chk" data-stmt-idx="${idx}" ${row.selected ? 'checked' : ''} />
                      <div class="stmt-row-main">
                        <div class="stmt-row-top">
                          <span class="stmt-date-pill">${escapeHtml(row.date)}</span>
                          <span class="stmt-title">${escapeHtml(row.title)}</span>
                          ${row.isDuplicate ? `<span class="sub-badge urgent">${escapeHtml(tt('stmt.badgeDuplicate'))}</span>` : ''}
                        </div>
                        <div class="stmt-row-controls">
                          <select class="select stmt-kind-sel" data-stmt-kind="${idx}">
                            <option value="expense" ${row.kind === 'expense' ? 'selected' : ''}>${escapeHtml(tt('stmt.kindExpense'))}</option>
                            <option value="income" ${row.kind === 'income' ? 'selected' : ''}>${escapeHtml(tt('stmt.kindIncome'))}</option>
                          </select>
                          ${
                            row.kind === 'expense'
                              ? `<select class="select stmt-cat-sel" data-stmt-cat="${idx}">${catOpts}</select>`
                              : `<span class="item-meta">${escapeHtml(tt('stmt.oneTimeReceived'))}</span>`
                          }
                          <strong class="item-amount ${row.kind === 'income' ? 'income' : 'expense'}" style="margin-left:auto;">
                            ${row.kind === 'income' ? '+' : '-'}${formatMoney(row.amountTry, latestState)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `
          : '';

      const inputTabHtml =
        modalState.tab === 'file'
          ? `
            <div id="stmt-dropzone" class="stmt-dropzone" tabindex="0" role="button">
              <div style="font-size:1.4rem;">📄</div>
              <div><strong>${modalState.fileName ? escapeHtml(modalState.fileName) : escapeHtml(tt('stmt.dropPrompt'))}</strong></div>
              <div class="hint-text">${escapeHtml(tt('stmt.dropSub'))}</div>
              <input id="stmt-file-input" type="file" accept=".xlsx,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none;" />
            </div>
          `
          : `
            <div class="form-grid" style="gap:8px;">
              <textarea id="stmt-paste-area" class="input" rows="4" style="height:auto; padding:10px; resize:vertical;" placeholder="${escapeHtml(tt('stmt.pastePlaceholder'))}">${escapeHtml(modalState.pasteDraft)}</textarea>
              <div style="display:flex; justify-content:flex-end;">
                <button type="button" id="stmt-parse-paste-btn" class="btn btn-secondary btn-sm">${escapeHtml(tt('stmt.btnParseRows'))}</button>
              </div>
            </div>
          `;

      root.innerHTML = `
        <div class="form-grid" style="gap:10px;">
          <div class="stmt-privacy-note">
            ${tt('stmt.privacyNoteHtml')}
          </div>

          <div class="stmt-tabs">
            <button type="button" class="stmt-tab-btn ${modalState.tab === 'file' ? 'active' : ''}" data-stmt-tab="file">${escapeHtml(tt('stmt.tabFile'))}</button>
            <button type="button" class="stmt-tab-btn ${modalState.tab === 'paste' ? 'active' : ''}" data-stmt-tab="paste">${escapeHtml(tt('stmt.tabPaste'))}</button>
          </div>

          ${inputTabHtml}
          ${modalState.loading ? `<div class="hint-text">${escapeHtml(tt('stmt.loadingFile'))}</div>` : ''}
          ${modalState.error ? `<div class="cash-gap-alert compact"><span>${escapeHtml(modalState.error)}</span></div>` : ''}
          ${manualMapperHtml}
          ${previewHtml}

          <div class="modal-actions" style="justify-content:space-between;">
            <button type="button" id="stmt-cancel-btn" class="btn btn-secondary btn-sm">${escapeHtml(tt('stmt.btnClose'))}</button>
            <button type="button" id="stmt-commit-btn" class="btn btn-primary btn-sm" ${totalSelected === 0 ? 'disabled' : ''}>
              ${escapeHtml(tt('stmt.btnImport', { count: totalSelected }))}
            </button>
          </div>
        </div>
      `;

      // Sekme geçişleri
      root.querySelectorAll('[data-stmt-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          modalState.tab = btn.dataset.stmtTab;
          modalState.error = '';
          render(root, close);
        });
      });

      // Dosya okuma akışı
      async function handleFile(file) {
        if (!file) return;
        modalState.fileName = file.name;
        modalState.loading = true;
        modalState.error = '';
        modalState.rows = [];
        modalState.needsManualMap = false;
        render(root, close);

        try {
          const buf = await file.arrayBuffer();
          const lowerName = file.name.toLowerCase();
          let grid = [];
          if (lowerName.endsWith('.xlsx')) {
            grid = await parseXlsxToGrid(buf);
          } else if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
            const text = decodeTextBuffer(buf);
            grid = parseCsvToGrid(text);
          } else {
            throw new Error(tt('stmt.errUnsupportedType'));
          }

          if (grid.length === 0) {
            throw new Error(tt('stmt.errEmptyFile'));
          }

          modalState.grid = grid;
          const colMap = detectHeaderAndColumns(grid);
          modalState.colMap = colMap;
          modalState.needsManualMap = !colMap.found;
          modalState.rows = extractRowsFromGrid(grid, colMap, App.Store.getState());
          if (modalState.rows.length === 0 && !modalState.needsManualMap) {
            modalState.needsManualMap = true;
          }
        } catch (err) {
          modalState.error = (err && err.message) || tt('stmt.errReadFail');
        } finally {
          modalState.loading = false;
          render(root, close);
        }
      }

      const dropzone = root.querySelector('#stmt-dropzone');
      const fileInp = root.querySelector('#stmt-file-input');
      if (dropzone && fileInp) {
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
          if (f) handleFile(f);
        });
        fileInp.addEventListener('change', () => {
          const f = fileInp.files && fileInp.files[0];
          if (f) handleFile(f);
        });
      }

      // Yapıştır sekmesi
      const pasteArea = root.querySelector('#stmt-paste-area');
      const parsePasteBtn = root.querySelector('#stmt-parse-paste-btn');
      if (pasteArea) {
        pasteArea.addEventListener('input', () => {
          modalState.pasteDraft = pasteArea.value;
        });
      }
      if (parsePasteBtn) {
        parsePasteBtn.addEventListener('click', () => {
          modalState.error = '';
          modalState.needsManualMap = false;
          modalState.rows = extractRowsFromPastedText(modalState.pasteDraft, App.Store.getState());
          if (modalState.rows.length === 0) {
            modalState.error = tt('stmt.errNoPasteRows');
          }
          render(root, close);
        });
      }

      // Manuel 3 sütun eşleyici (yalnızca otomatik bulunamazsa görünür)
      const cDate = root.querySelector('#stmt-col-date');
      const cDesc = root.querySelector('#stmt-col-desc');
      const cAmt = root.querySelector('#stmt-col-amt');
      if (cDate && cDesc && cAmt) {
        const reparseManual = () => {
          modalState.colMap = {
            found: false,
            headerRow: 0,
            dateCol: Number(cDate.value),
            descCol: Number(cDesc.value),
            amountCol: Number(cAmt.value),
            debitCol: -1,
            creditCol: -1,
            dirCol: -1,
          };
          modalState.rows = extractRowsFromGrid(modalState.grid, modalState.colMap, App.Store.getState());
          render(root, close);
        };
        cDate.addEventListener('change', reparseManual);
        cDesc.addEventListener('change', reparseManual);
        cAmt.addEventListener('change', reparseManual);
      }

      // Önizleme satır kontrolleri
      const selAllBtn = root.querySelector('#stmt-sel-all');
      if (selAllBtn) {
        selAllBtn.addEventListener('click', () => {
          modalState.rows.forEach((r) => (r.selected = true));
          render(root, close);
        });
      }
      const selNoneBtn = root.querySelector('#stmt-sel-none');
      if (selNoneBtn) {
        selNoneBtn.addEventListener('click', () => {
          modalState.rows.forEach((r) => (r.selected = false));
          render(root, close);
        });
      }

      root.querySelectorAll('[data-stmt-idx]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const i = Number(chk.dataset.stmtIdx);
          if (modalState.rows[i]) modalState.rows[i].selected = chk.checked;
          render(root, close);
        });
      });

      root.querySelectorAll('[data-stmt-kind]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const i = Number(sel.dataset.stmtKind);
          if (modalState.rows[i]) {
            modalState.rows[i].kind = sel.value;
            if (sel.value === 'expense' && !modalState.rows[i].categoryId) {
              modalState.rows[i].categoryId = matchCategoryId(modalState.rows[i].title, App.Store.getState().categories);
            }
          }
          render(root, close);
        });
      });

      root.querySelectorAll('[data-stmt-cat]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const i = Number(sel.dataset.stmtCat);
          if (modalState.rows[i]) modalState.rows[i].categoryId = sel.value;
        });
      });

      const stmtAccSel = root.querySelector('#stmt-account-sel');
      if (stmtAccSel) {
        stmtAccSel.addEventListener('change', () => {
          modalState.accountId = stmtAccSel.value || '';
        });
      }

      root.querySelector('#stmt-cancel-btn').addEventListener('click', close);
      root.querySelector('#stmt-commit-btn').addEventListener('click', () => {
        const chosen = modalState.rows.filter((r) => r.selected);
        if (chosen.length === 0) return;
        const result = App.Store.importStatementEntries(chosen, { accountId: modalState.accountId || '' });
        const addedTotal = result.expenseIds.length + result.incomeIds.length;
        close();
        if (addedTotal > 0) {
          App.UI.showToast(
            tt('stmt.toastImported', { exp: result.expenseIds.length, inc: result.incomeIds.length }),
            {
              actionLabel: tt('stmt.btnUndo'),
              duration: 5000,
              onAction: () => {
                App.Store.undoStatementImport(
                  result.expenseIds,
                  result.incomeIds,
                  result.prevIncomeMode,
                  result.synthesizedPrimaryId
                );
                App.UI.showToast(tt('stmt.toastUndone'));
              },
            }
          );
        }
      });
    }

    App.UI.openModal(
      tt('stmt.modalTitle'),
      '<div id="stmt-root"></div>',
      (root, close) => {
        render(root, close);
      },
      { wide: true }
    );
  }

  App.Features = App.Features || {};
  App.Features.StatementImport = { openStatementImportModal };
})(window);
