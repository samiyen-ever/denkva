/* ==========================================================================
   MaaşAkışı - Profesyonel Excel (.xlsx) Rapor Dışa Aktarımı (ExcelJS)
   5 sekme: Özet Dashboard · Gelirler · Giderler · Abonelikler · Dönem Arşivi
   Tüm tutarlar aktif para birimine (TRY / USD / EUR) merkezi motordan çevrilir.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const SHEET = {
    dash: 'Özet Dashboard',
    inc: 'Gelirler',
    exp: 'Giderler',
    sub: 'Abonelikler',
    arc: 'Dönem Arşivi',
    acc: 'Varlık & Kartlar',
  };

  const COLOR = {
    navy: 'FF0F172A',
    slate: 'FF1E293B',
    zebra: 'FFF8FAFC',
    border: 'FFE2E8F0',
    text: 'FF0F172A',
    muted: 'FF475569',
    labelBg: 'FFF1F5F9',
    accent: 'FF2563EB',
    white: 'FFFFFFFF',
    okBg: 'FFDCFCE7',
    okFg: 'FF166534',
    pendBg: 'FFFEF3C7',
    pendFg: 'FF92400E',
    offBg: 'FFE2E8F0',
    offFg: 'FF475569',
    netBg: 'FFEFF6FF',
  };

  const CUR_SYMBOL = { TRY: '₺', USD: '$', EUR: '€' };
  const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const PLAN_NAMES = {
    '50_30_20': '50 / 30 / 20 Kuralı',
    pay_yourself_first: 'Önce Kendine Öde',
    zero_based: 'Sıfır Tabanlı Bütçe',
    daily_limit: 'Günlük Limit',
  };

  const BORDER = {
    top: { style: 'thin', color: { argb: COLOR.border } },
    left: { style: 'thin', color: { argb: COLOR.border } },
    bottom: { style: 'thin', color: { argb: COLOR.border } },
    right: { style: 'thin', color: { argb: COLOR.border } },
  };

  const MAX_COL_WIDTH = 80;

  // ---------- Yardımcılar ----------
  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function sheetRef(name) {
    return "'" + String(name).replace(/'/g, "''") + "'";
  }

  // SUMIF ölçütü: joker karakterleri (* ? ~) ve tırnakları güvenle kaçırır, "=" ile birebir eşleşir
  function critEq(text) {
    const escaped = String(text).replace(/[~*?]/g, (m) => '~' + m).replace(/"/g, '""');
    return '"=' + escaped + '"';
  }

  function isoToUtcDate(iso) {
    const p = String(iso || '').split('-');
    if (p.length !== 3) return null;
    const y = Number(p[0]);
    const m = Number(p[1]);
    const d = Number(p[2]);
    if (!y || !m || !d) return null;
    return new Date(Date.UTC(y, m - 1, d));
  }

  function localDateToUtc(d) {
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  }

  function clampDayOfMonth(year, monthIdx, day) {
    const last = new Date(year, monthIdx + 1, 0).getDate();
    return Math.min(Math.max(1, Number(day) || 1), last);
  }

  function fill(argb) {
    return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
  }

  function baseFont(extra) {
    return Object.assign({ name: 'Calibri', size: 11, color: { argb: COLOR.text } }, extra || {});
  }

  function statusStyle(text) {
    if (text === 'Alındı' || text === 'Ödendi') {
      return { fill: COLOR.okBg, fg: COLOR.okFg };
    }
    if (text === 'Bekleniyor' || text === 'Sıradaki') {
      return { fill: COLOR.pendBg, fg: COLOR.pendFg };
    }
    if (text === 'Pasif') {
      return { fill: COLOR.offBg, fg: COLOR.offFg };
    }
    return null;
  }

  function put(ws, r, c, value, opts) {
    const o = opts || {};
    const cell = ws.getCell(r, c);
    cell.value = value;
    cell.font = o.font || baseFont();
    if (o.numFmt) cell.numFmt = o.numFmt;
    if (o.fill) cell.fill = fill(o.fill);
    cell.alignment = Object.assign({ vertical: 'middle' }, o.align || {});
    cell.border = BORDER;
    return cell;
  }

  function mergeSkip(ws, r1, c1, r2, c2) {
    ws.mergeCells(r1, c1, r2, c2);
    if (!ws._skipWidth) ws._skipWidth = new Set();
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) ws._skipWidth.add(r + ',' + c);
    }
  }

  function writeHeaderRow(ws, headers) {
    headers.forEach((h, i) => {
      put(ws, 1, i + 1, h, {
        fill: COLOR.slate,
        font: baseFont({ bold: true, color: { argb: COLOR.white } }),
        align: { horizontal: 'center', vertical: 'middle' },
      });
    });
    ws.getRow(1).height = 28;
  }

  function cellDisplayLength(cell) {
    let v = cell.value;
    if (v === null || v === undefined) return 0;
    let len = 0;
    if (v instanceof Date) {
      len = 10;
    } else {
      if (typeof v === 'object' && v.formula !== undefined) v = v.result;
      if (v === null || v === undefined) {
        len = 10;
      } else if (typeof v === 'number') {
        const fmt = String(cell.numFmt || '');
        if (fmt.indexOf('%') >= 0) {
          len = (v * 100).toFixed(1).length + 1;
        } else if (fmt.indexOf('"') >= 0) {
          len =
            v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).length + 2;
        } else {
          len = String(v).length;
        }
      } else if (typeof v === 'object' && v.richText) {
        len = v.richText.map((t) => t.text).join('').length;
      } else {
        len = String(v)
          .split('\n')
          .reduce((m, s) => Math.max(m, s.length), 0);
      }
    }
    const bold = cell.font && cell.font.bold;
    return Math.ceil(len * (bold ? 1.15 : 1));
  }

  // Tüm satır içeriklerini tarar; +4 güvenli pay ve minimum 12 ile sütun genişliği belirler (#### engeli)
  function applyAutoWidths(ws, colCount, opts) {
    const o = opts || {};
    const maxLen = {};
    ws.eachRow({ includeEmpty: false }, (row, rn) => {
      row.eachCell({ includeEmpty: false }, (cell, cn) => {
        if (ws._skipWidth && ws._skipWidth.has(rn + ',' + cn)) return;
        let len = cellDisplayLength(cell);
        if (o.headerExtra && rn === 1) len += o.headerExtra;
        if (!maxLen[cn] || len > maxLen[cn]) maxLen[cn] = len;
      });
    });
    for (let c = 1; c <= colCount; c++) {
      let w = Math.max(12, (maxLen[c] || 0) + 4);
      if (o.minWidths && o.minWidths[c]) w = Math.max(w, o.minWidths[c]);
      ws.getColumn(c).width = Math.min(MAX_COL_WIDTH, w);
    }
  }

  function setupPrint(ws, opts) {
    ws.pageSetup = {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      horizontalCentered: true,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 },
    };
    if (opts && opts.titlesRow) {
      ws.pageSetup.printTitlesRow = '1:1';
    }
  }

  function styleDataCell(ws, r, c, value, zebra, kind, numFmt) {
    const align =
      kind === 'amount'
        ? { horizontal: 'right' }
        : kind === 'center'
        ? { horizontal: 'center' }
        : { horizontal: 'left', indent: 1 };
    return put(ws, r, c, value, {
      fill: zebra ? COLOR.zebra : COLOR.white,
      numFmt: numFmt,
      align,
    });
  }

  function styleStatusCell(ws, r, c, text) {
    const st = statusStyle(text);
    const cell = put(ws, r, c, text, {
      fill: st ? st.fill : COLOR.white,
      font: baseFont({ bold: true, color: { argb: st ? st.fg : COLOR.text } }),
      align: { horizontal: 'center' },
    });
    return cell;
  }

  function styleTotalRow(ws, r, colCount, labelColSpan, label) {
    for (let c = 1; c <= colCount; c++) {
      put(ws, r, c, null, {
        fill: COLOR.slate,
        font: baseFont({ bold: true, color: { argb: COLOR.white } }),
      });
    }
    mergeSkip(ws, r, 1, r, labelColSpan);
    const lc = ws.getCell(r, 1);
    lc.value = label;
    lc.font = baseFont({ bold: true, color: { argb: COLOR.white } });
    lc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(r).height = 28;
  }

  function placeholderRow(ws, r, colCount, text) {
    for (let c = 1; c <= colCount; c++) {
      put(ws, r, c, null, { fill: COLOR.zebra });
    }
    const cell = put(ws, r, 2, text, {
      fill: COLOR.zebra,
      font: baseFont({ italic: true, color: { argb: COLOR.muted } }),
      align: { horizontal: 'left', indent: 1 },
    });
    ws._skipWidth = ws._skipWidth || new Set();
    ws._skipWidth.add(r + ',2');
    ws.getRow(r).height = 24;
    return cell;
  }

  // ---------- Veri toplama (merkezi motordan) ----------
  function collectIncomeRows(state, conv, code) {
    const CF = App.Cashflow;
    const rows = [];
    CF.getActiveIncomeEntries(state).forEach((item) => {
      const monthlyTry = CF.getMonthlyNormalizedTry(item);
      if (!(monthlyTry > 0)) return;
      const occ = CF.getNextIncomeOccurrence(item);
      const freq = item.frequency || 'monthly';
      const isVar = item.amountType === 'variable';
      const notes = [];
      if (item.isPrimary) notes.push('Ana gelir');
      if (isVar && (Number(item.minAmountTry) > 0 || Number(item.maxAmountTry) > 0)) {
        const f = (n) => conv(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        notes.push('Aralık: ' + f(item.minAmountTry) + ' – ' + f(item.maxAmountTry) + ' ' + code);
      }
      if (freq === 'weekly') notes.push('Aylık karşılığı: haftalık ×4');
      else if (freq === 'biweekly') notes.push('Aylık karşılığı: 2 haftalık ×2');
      else if (freq === 'yearly') notes.push('Aylık karşılığı: yıllık ÷12');
      if (item.weekendRule && item.weekendRule !== 'none') {
        notes.push('Hafta sonu: ' + (CF.WEEKEND_RULE_LABELS[item.weekendRule] || item.weekendRule));
      }
      rows.push({
        date: localDateToUtc(occ.date),
        title: item.title || 'Gelir',
        type: (CF.FREQUENCY_LABELS[freq] || 'Aylık') + ' · ' + (isVar ? 'Değişken / Tahmini' : 'Sabit'),
        status: item.status === 'expected' ? 'Bekleniyor' : 'Alındı',
        amount: conv(monthlyTry),
        note: notes.join(' · '),
      });
    });
    rows.sort((a, b) => a.date - b.date);
    return rows;
  }

  function collectExpenseRows(state, conv) {
    const rows = [];
    (state.expenses || []).forEach((e) => {
      const amt = Number(e.amountTry) || 0;
      if (amt <= 0) return;
      const tag = App.Store.getTagById(e.tagId);
      rows.push({
        date: isoToUtcDate(e.date) || localDateToUtc(new Date()),
        title: e.title || 'Harcama',
        category: App.Store.getCategoryById(e.categoryId).name,
        tag: tag ? tag.name : 'Etiketsiz',
        status: e.status === 'upcoming' ? 'Sıradaki' : 'Ödendi',
        amount: conv(amt),
      });
    });

    if (state.modules && state.modules.installments) {
      const now = new Date();
      (state.installments || []).forEach((i) => {
        const isLive = i.active && (i.type === 'fixed' || (Number(i.remainingMonths) || 0) > 0);
        const amt = Number(i.monthlyAmountTry) || 0;
        if (!isLive || amt <= 0) return;
        const day = clampDayOfMonth(now.getFullYear(), now.getMonth(), i.dueDay);
        rows.push({
          date: new Date(Date.UTC(now.getFullYear(), now.getMonth(), day)),
          title:
            (i.title || 'Sabit Gider') +
            (i.type === 'installment' ? ' (Taksit ' + i.remainingMonths + '/' + i.totalMonths + ')' : ' (Sabit)'),
          category: 'Sabit & Taksitler',
          tag: 'Etiketsiz',
          status: i.paymentStatus === 'paid' ? 'Ödendi' : 'Sıradaki',
          amount: conv(amt),
        });
      });
    }
    rows.sort((a, b) => a.date - b.date);
    return rows;
  }

  function collectSubscriptionRows(state, conv) {
    const rows = [];
    (state.subscriptions || []).forEach((s) => {
      const amt = Number(s.amountTry) || 0;
      const isYearly = s.billingCycle === 'yearly';
      const day = Math.min(31, Math.max(1, Number(s.renewalDay) || 1));
      let status = 'Sıradaki';
      if (!s.active) status = 'Pasif';
      else if (s.paymentStatus === 'paid') status = 'Ödendi';
      rows.push({
        name: s.name || 'Abonelik',
        period: isYearly ? 'Yıllık' : 'Aylık',
        dayText: isYearly
          ? day + ' ' + (MONTHS_TR[Math.min(12, Math.max(1, Number(s.renewalMonth) || 1)) - 1] || '')
          : 'Ayın ' + day + '. günü',
        status,
        isYearly,
        // Girilen tutar: aylıksa aylık, yıllıksa yıllık maliyet
        base: conv(amt),
      });
    });
    return rows;
  }

  // ---------- Çalışma kitabı ----------
  function buildWorkbook() {
    if (!global.ExcelJS) {
      throw new Error('Excel kütüphanesi (exceljs) yüklenemedi. Sayfayı yenileyip tekrar deneyin.');
    }

    const state = App.Store.getState();
    const snap = App.Hub.getSnapshot();
    const code = CUR_SYMBOL[state.currency] ? state.currency : 'TRY';
    const sym = CUR_SYMBOL[code];
    const moneyFmt = '#,##0.00 "' + sym + '";[Red]-#,##0.00 "' + sym + '"';
    const pctFmt = '0.0%';
    const conv = (tryAmount) => round2(App.Utils.fromTry(tryAmount, code, state.rates));

    const incRows = collectIncomeRows(state, conv, code);
    const expRows = collectExpenseRows(state, conv);
    const subRows = collectSubscriptionRows(state, conv);
    const history = Array.isArray(state.periodHistory) ? state.periodHistory : [];

    const wb = new global.ExcelJS.Workbook();
    wb.creator = 'Denkva v2';
    wb.lastModifiedBy = 'Denkva v2';
    wb.created = new Date();
    wb.modified = new Date();
    wb.title = 'Denkva — Kişisel Bütçe & Nakit Akışı Raporu';

    const wsD = wb.addWorksheet(SHEET.dash, {
      properties: { tabColor: { argb: COLOR.accent } },
      views: [{ showGridLines: false }],
    });
    const wsI = wb.addWorksheet(SHEET.inc, {
      properties: { tabColor: { argb: 'FF16A34A' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    const wsE = wb.addWorksheet(SHEET.exp, {
      properties: { tabColor: { argb: 'FFDC2626' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    const wsS = wb.addWorksheet(SHEET.sub, {
      properties: { tabColor: { argb: 'FF6366F1' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    const wsA = wb.addWorksheet(SHEET.arc, {
      properties: { tabColor: { argb: 'FF64748B' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    // ===== Sekme 2: Gelirler =====
    writeHeaderRow(wsI, ['Tarih', 'Başlık', 'Tür', 'Durum', 'Tutar', 'Para Birimi', 'Not']);
    let incSum = 0;
    let incReceived = 0;
    let incExpected = 0;
    if (incRows.length === 0) {
      placeholderRow(wsI, 2, 7, 'Henüz gelir kaydı bulunmuyor');
    }
    incRows.forEach((row, i) => {
      const r = 2 + i;
      const z = i % 2 === 1;
      styleDataCell(wsI, r, 1, row.date, z, 'center', 'yyyy-mm-dd');
      styleDataCell(wsI, r, 2, row.title, z, 'text');
      styleDataCell(wsI, r, 3, row.type, z, 'text');
      styleStatusCell(wsI, r, 4, row.status);
      styleDataCell(wsI, r, 5, row.amount, z, 'amount', moneyFmt);
      styleDataCell(wsI, r, 6, code, z, 'center');
      const noteCell = styleDataCell(wsI, r, 7, row.note || '', z, 'text');
      const long = (row.note || '').length > 76;
      if (long) noteCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1, wrapText: true };
      wsI.getRow(r).height = long ? 40 : 24;
      incSum += row.amount;
      if (row.status === 'Alındı') incReceived += row.amount;
      else incExpected += row.amount;
    });
    const incLast = Math.max(2, 1 + incRows.length);
    const incTotalRow = incLast + 1;
    styleTotalRow(wsI, incTotalRow, 7, 4, 'GENEL TOPLAM');
    const incTotalCell = wsI.getCell(incTotalRow, 5);
    incTotalCell.value = { formula: 'SUM(E2:E' + incLast + ')', result: round2(incSum) };
    incTotalCell.numFmt = moneyFmt;
    incTotalCell.alignment = { horizontal: 'right', vertical: 'middle' };
    wsI.getCell(incTotalRow, 6).value = code;
    wsI.getCell(incTotalRow, 6).alignment = { horizontal: 'center', vertical: 'middle' };
    wsI.autoFilter = 'A1:G' + incLast;
    applyAutoWidths(wsI, 7, { headerExtra: 3 });
    setupPrint(wsI, { titlesRow: true });

    // ===== Sekme 3: Giderler =====
    writeHeaderRow(wsE, ['Tarih', 'Başlık', 'Kategori', 'Etiket', 'Durum', 'Tutar', 'Para Birimi']);
    let expSum = 0;
    let expPaid = 0;
    let expUpcoming = 0;
    if (expRows.length === 0) {
      placeholderRow(wsE, 2, 7, 'Henüz gider kaydı bulunmuyor');
    }
    expRows.forEach((row, i) => {
      const r = 2 + i;
      const z = i % 2 === 1;
      styleDataCell(wsE, r, 1, row.date, z, 'center', 'yyyy-mm-dd');
      styleDataCell(wsE, r, 2, row.title, z, 'text');
      styleDataCell(wsE, r, 3, row.category, z, 'text');
      styleDataCell(wsE, r, 4, row.tag, z, 'text');
      styleStatusCell(wsE, r, 5, row.status);
      styleDataCell(wsE, r, 6, row.amount, z, 'amount', moneyFmt);
      styleDataCell(wsE, r, 7, code, z, 'center');
      wsE.getRow(r).height = 24;
      expSum += row.amount;
      if (row.status === 'Ödendi') expPaid += row.amount;
      else expUpcoming += row.amount;
    });
    const expLast = Math.max(2, 1 + expRows.length);
    const expTotalRow = expLast + 1;
    styleTotalRow(wsE, expTotalRow, 7, 5, 'GENEL TOPLAM');
    const expTotalCell = wsE.getCell(expTotalRow, 6);
    expTotalCell.value = { formula: 'SUM(F2:F' + expLast + ')', result: round2(expSum) };
    expTotalCell.numFmt = moneyFmt;
    expTotalCell.alignment = { horizontal: 'right', vertical: 'middle' };
    wsE.getCell(expTotalRow, 7).value = code;
    wsE.getCell(expTotalRow, 7).alignment = { horizontal: 'center', vertical: 'middle' };
    wsE.autoFilter = 'A1:G' + expLast;
    applyAutoWidths(wsE, 7, { headerExtra: 3 });
    setupPrint(wsE, { titlesRow: true });

    // ===== Sekme 4: Abonelikler =====
    writeHeaderRow(wsS, ['Abonelik Adı', 'Periyot', 'Ödeme Günü', 'Durum', 'Aylık Maliyet', 'Yıllık Maliyet', 'Para Birimi']);
    let subMonthlyActive = 0;
    let subYearlyActive = 0;
    let subPaid = 0;
    let subUpcoming = 0;
    if (subRows.length === 0) {
      placeholderRow(wsS, 2, 7, 'Henüz abonelik kaydı bulunmuyor');
      wsS.getCell(2, 2).value = null;
      wsS.getCell(2, 1).value = 'Henüz abonelik kaydı bulunmuyor';
      wsS.getCell(2, 1).font = baseFont({ italic: true, color: { argb: COLOR.muted } });
      wsS.getCell(2, 1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      wsS._skipWidth.add('2,1');
    }
    subRows.forEach((row, i) => {
      const r = 2 + i;
      const z = i % 2 === 1;
      styleDataCell(wsS, r, 1, row.name, z, 'text');
      styleDataCell(wsS, r, 2, row.period, z, 'center');
      styleDataCell(wsS, r, 3, row.dayText, z, 'center');
      styleStatusCell(wsS, r, 4, row.status);
      let monthly;
      let yearly;
      if (row.isYearly) {
        yearly = row.base;
        monthly = yearly / 12;
        styleDataCell(wsS, r, 5, { formula: 'IFERROR(F' + r + '/12,0)', result: monthly }, z, 'amount', moneyFmt);
        styleDataCell(wsS, r, 6, yearly, z, 'amount', moneyFmt);
      } else {
        monthly = row.base;
        yearly = monthly * 12;
        styleDataCell(wsS, r, 5, monthly, z, 'amount', moneyFmt);
        styleDataCell(wsS, r, 6, { formula: 'IFERROR(E' + r + '*12,0)', result: yearly }, z, 'amount', moneyFmt);
      }
      styleDataCell(wsS, r, 7, code, z, 'center');
      wsS.getRow(r).height = 24;
      row.monthly = monthly;
      row.yearly = yearly;
      if (row.status !== 'Pasif') {
        subMonthlyActive += monthly;
        subYearlyActive += yearly;
        if (row.status === 'Ödendi') subPaid += monthly;
        else subUpcoming += monthly;
      }
    });
    const subLast = Math.max(2, 1 + subRows.length);
    const subTotalRow = subLast + 1;
    styleTotalRow(wsS, subTotalRow, 7, 4, 'TOPLAM (Aktif Abonelikler)');
    const subTotM = wsS.getCell(subTotalRow, 5);
    subTotM.value = {
      formula: 'SUMIF(D2:D' + subLast + ',"<>Pasif",E2:E' + subLast + ')',
      result: subMonthlyActive,
    };
    subTotM.numFmt = moneyFmt;
    subTotM.alignment = { horizontal: 'right', vertical: 'middle' };
    const subTotY = wsS.getCell(subTotalRow, 6);
    subTotY.value = {
      formula: 'SUMIF(D2:D' + subLast + ',"<>Pasif",F2:F' + subLast + ')',
      result: subYearlyActive,
    };
    subTotY.numFmt = moneyFmt;
    subTotY.alignment = { horizontal: 'right', vertical: 'middle' };
    wsS.getCell(subTotalRow, 7).value = code;
    wsS.getCell(subTotalRow, 7).alignment = { horizontal: 'center', vertical: 'middle' };
    wsS.autoFilter = 'A1:G' + subLast;
    applyAutoWidths(wsS, 7, { headerExtra: 3 });
    setupPrint(wsS, { titlesRow: true });

    // ===== Sekme 5: Dönem Arşivi =====
    writeHeaderRow(wsA, [
      'Dönem',
      'Toplam Gelir',
      'Toplam Gider',
      'Net / Tampon',
      'Gerçekleşme Oranı',
      'En Yüksek Kategori',
      'Dönem Sonu Tampon',
    ]);
    if (history.length === 0) {
      for (let c = 1; c <= 7; c++) put(wsA, 2, c, null, { fill: COLOR.zebra });
      mergeSkip(wsA, 2, 1, 2, 7);
      const info = wsA.getCell(2, 1);
      info.value = 'Henüz kapatılmış dönem arşivi bulunmuyor';
      info.font = baseFont({ italic: true, color: { argb: COLOR.muted } });
      info.alignment = { horizontal: 'center', vertical: 'middle' };
      wsA.getRow(2).height = 30;
    } else {
      history.forEach((rep, i) => {
        const r = 2 + i;
        const z = i % 2 === 1;
        const totalExpTry = Number(rep.totalExpensesTry) || Number(rep.paidTry) || 0;
        const paidTry = Number(rep.paidTry) || 0;
        const realization =
          rep.paymentRealizationPct != null
            ? Number(rep.paymentRealizationPct) / 100
            : totalExpTry > 0
            ? paidTry / totalExpTry
            : 0;
        styleDataCell(wsA, r, 1, rep.label || 'Dönem', z, 'text');
        styleDataCell(wsA, r, 2, conv(rep.totalIncomeTry), z, 'amount', moneyFmt);
        styleDataCell(wsA, r, 3, conv(totalExpTry), z, 'amount', moneyFmt);
        styleDataCell(wsA, r, 4, conv(rep.netChangeTry), z, 'amount', moneyFmt);
        styleDataCell(wsA, r, 5, Math.max(0, Math.min(1, realization)), z, 'amount', '0%');
        styleDataCell(wsA, r, 6, rep.topCategoryName || '—', z, 'text');
        styleDataCell(wsA, r, 7, conv(rep.bufferBalanceTry), z, 'amount', moneyFmt);
        wsA.getRow(r).height = 24;
      });
      wsA.autoFilter = 'A1:G' + (1 + history.length);
    }
    applyAutoWidths(wsA, 7, { headerExtra: history.length ? 3 : 0 });
    setupPrint(wsA, { titlesRow: true });

    // ===== Sekme 1: Özet Dashboard =====
    const cycle = snap.health.cycle;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const exportedAt = App.Utils.getTodayIso() + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
    const goldRateNum = Number(state.rates && state.rates.GOLD) || App.Defaults.DEFAULT_RATES.GOLD || 3350;
    const goldRateFmt = goldRateNum.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rateText =
      code === 'TRY'
        ? 'TRY (₺) · 1 gr Altın = ' + goldRateFmt + ' ₺'
        : code +
          ' (' +
          sym +
          ') · 1 USD = ' +
          Number(state.rates.USD).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
          ' ₺ · 1 EUR = ' +
          Number(state.rates.EUR).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
          ' ₺ · 1 gr Altın = ' +
          goldRateFmt +
          ' ₺';

    // Başlık bloğu
    for (let c = 1; c <= 3; c++) put(wsD, 1, c, null, { fill: COLOR.navy });
    mergeSkip(wsD, 1, 1, 1, 3);
    const t1 = wsD.getCell(1, 1);
    t1.value = 'Denkva v2 — Kişisel Bütçe & Nakit Akışı Raporu';
    t1.font = baseFont({ bold: true, size: 18, color: { argb: COLOR.white } });
    t1.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsD.getRow(1).height = 42;

    for (let c = 1; c <= 3; c++) put(wsD, 2, c, null, { fill: COLOR.slate });
    mergeSkip(wsD, 2, 1, 2, 3);
    const t2 = wsD.getCell(2, 1);
    t2.value = 'Cihazınızdaki yerel verilerden üretilmiştir · Tüm tutarlar seçili para birimindedir';
    t2.font = baseFont({ italic: true, size: 10, color: { argb: 'FFCBD5E1' } });
    t2.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsD.getRow(2).height = 24;
    wsD.getRow(3).height = 10;

    const metaRows = [
      [
        'Rapor Dönemi',
        MONTHS_TR[now.getMonth()] + ' ' + now.getFullYear() + ' · Maaş günü: ayın ' + state.payday + '. günü',
      ],
      [
        'Dönem Sayacı',
        (cycle.daysLeft === 0
          ? 'Bugün yeni dönem başlıyor'
          : 'Sonraki maaş: ' + cycle.dateLabel + ' · ' + cycle.daysLeft + ' gün kaldı') +
          ' (%' +
          cycle.cycleProgressPct +
          ' tamamlandı)',
      ],
      ['Dışa Aktarma Tarihi', exportedAt],
      ['Aktif Para Birimi', rateText],
      ['Seçili Plan Modeli', PLAN_NAMES[state.budgetModel] || state.budgetModel],
    ];
    let r = 4;
    metaRows.forEach((m) => {
      put(wsD, r, 1, m[0], {
        fill: COLOR.labelBg,
        font: baseFont({ bold: true }),
        align: { horizontal: 'left', indent: 1 },
      });
      put(wsD, r, 2, null, { fill: COLOR.white });
      put(wsD, r, 3, null, { fill: COLOR.white });
      mergeSkip(wsD, r, 2, r, 3);
      const vc = wsD.getCell(r, 2);
      vc.value = m[1];
      vc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      wsD.getRow(r).height = 24;
      r++;
    });
    wsD.getRow(r).height = 12;
    r++;

    function sectionTitle(text) {
      for (let c = 1; c <= 3; c++) {
        const cell = wsD.getCell(r, c);
        cell.border = { bottom: { style: 'medium', color: { argb: COLOR.accent } } };
      }
      mergeSkip(wsD, r, 1, r, 3);
      const cell = wsD.getCell(r, 1);
      cell.value = text;
      cell.font = baseFont({ bold: true, size: 13 });
      cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      wsD.getRow(r).height = 28;
      r++;
    }

    function tableHeader(labels) {
      labels.forEach((lbl, i) => {
        put(wsD, r, i + 1, lbl, {
          fill: COLOR.slate,
          font: baseFont({ bold: true, color: { argb: COLOR.white } }),
          align: { horizontal: i === 0 ? 'left' : 'center', indent: i === 0 ? 1 : 0 },
        });
      });
      wsD.getRow(r).height = 26;
      r++;
    }

    // KPI Özet Tablosu
    sectionTitle('Temel Göstergeler (KPI)');
    tableHeader(['Gösterge', 'Tutar', 'Kaynak / Hesaplama']);
    const kpiStart = r;
    const K = (idx) => kpiStart + idx;
    const incRng = (col) => sheetRef(SHEET.inc) + '!' + col + '2:' + col + incLast;
    const expRng = (col) => sheetRef(SHEET.exp) + '!' + col + '2:' + col + expLast;
    const subRng = (col) => sheetRef(SHEET.sub) + '!' + col + '2:' + col + subLast;
    const subTotalRef = sheetRef(SHEET.sub) + '!E' + subTotalRow;

    const liveBufferTry =
      App.Store.getBufferLiveValueTry
        ? App.Store.getBufferLiveValueTry(state.buffer, state.rates)
        : Number(state.buffer && state.buffer.balanceTry) || 0;
    const bufferBalance = conv(liveBufferTry);
    const bufferNet = conv(state.buffer && state.buffer.periodNetTry);
    const totalExpense = expSum + subMonthlyActive;
    const paidAll = expPaid + subPaid;
    const upcomingAll = expUpcoming + subUpcoming;
    const netFree = incReceived - paidAll - upcomingAll - bufferNet;

    const kpis = [
      {
        label: 'Toplam Gelir',
        value: { formula: 'IFERROR(SUM(' + incRng('E') + '),0)', result: round2(incSum) },
        note: 'Gelirler sekmesi · SUM',
        color: COLOR.okFg,
      },
      {
        label: 'Alınan Gelir',
        value: {
          formula: 'IFERROR(SUMIF(' + incRng('D') + ',' + critEq('Alındı') + ',' + incRng('E') + '),0)',
          result: round2(incReceived),
        },
        note: 'Gelirler · SUMIF (Alındı)',
        color: COLOR.okFg,
      },
      {
        label: 'Beklenen Gelir',
        value: {
          formula: 'IFERROR(SUMIF(' + incRng('D') + ',' + critEq('Bekleniyor') + ',' + incRng('E') + '),0)',
          result: round2(incExpected),
        },
        note: 'Gelirler · SUMIF (Bekleniyor)',
        color: COLOR.pendFg,
      },
      {
        label: 'Toplam Gider',
        value: {
          formula: 'IFERROR(SUM(' + expRng('F') + ')+' + subTotalRef + ',0)',
          result: round2(totalExpense),
        },
        note: 'Giderler + Abonelikler (aylık karşılık)',
        color: 'FFB91C1C',
      },
      {
        label: 'Ödenen Gider',
        value: {
          formula:
            'IFERROR(SUMIF(' +
            expRng('E') +
            ',' +
            critEq('Ödendi') +
            ',' +
            expRng('F') +
            ')+SUMIF(' +
            subRng('D') +
            ',' +
            critEq('Ödendi') +
            ',' +
            subRng('E') +
            '),0)',
          result: round2(paidAll),
        },
        note: 'SUMIF (Ödendi) · Gider + Abonelik',
        color: COLOR.okFg,
      },
      {
        label: 'Sıradaki Gider',
        value: {
          formula:
            'IFERROR(SUMIF(' +
            expRng('E') +
            ',' +
            critEq('Sıradaki') +
            ',' +
            expRng('F') +
            ')+SUMIF(' +
            subRng('D') +
            ',' +
            critEq('Sıradaki') +
            ',' +
            subRng('E') +
            '),0)',
          result: round2(upcomingAll),
        },
        note: 'SUMIF (Sıradaki) · Gider + Abonelik',
        color: COLOR.pendFg,
      },
      {
        label: 'Tampon Kavanozu',
        value: bufferBalance,
        note: 'Kıt günler yedek fon bakiyesi',
        color: COLOR.text,
      },
      {
        label: 'Dönem Tampon Hareketi (Net)',
        value: bufferNet,
        note: 'Bu dönem tampona aktarılan (+) / çekilen (−)',
        color: COLOR.text,
      },
      {
        label: 'Net Kalan Bakiye',
        value: {
          formula: 'IFERROR(B' + K(1) + '-B' + K(4) + '-B' + K(5) + '-B' + K(7) + ',0)',
          result: round2(netFree),
        },
        note: 'Alınan − Ödenen − Sıradaki − Tampon hareketi',
        color: COLOR.accent,
        highlight: true,
      },
    ];

    kpis.forEach((k, i) => {
      const z = i % 2 === 1;
      const bg = k.highlight ? COLOR.netBg : z ? COLOR.zebra : COLOR.white;
      put(wsD, r, 1, k.label, {
        fill: bg,
        font: baseFont({ bold: Boolean(k.highlight) }),
        align: { horizontal: 'left', indent: 1 },
      });
      put(wsD, r, 2, k.value, {
        fill: bg,
        numFmt: moneyFmt,
        font: baseFont({ bold: true, size: k.highlight ? 13 : 11, color: { argb: k.color } }),
        align: { horizontal: 'right' },
      });
      put(wsD, r, 3, k.note, {
        fill: bg,
        font: baseFont({ size: 10, color: { argb: COLOR.muted } }),
        align: { horizontal: 'left', indent: 1 },
      });
      wsD.getRow(r).height = k.highlight ? 30 : 26;
      r++;
    });
    const totalExpenseCellRef = '$B$' + K(3);
    wsD.getRow(r).height = 14;
    r++;

    // Kategori Bazlı Gider Özeti
    sectionTitle('Kategori Bazlı Gider Özeti');
    tableHeader(['Kategori', 'Tutar', 'Pay (%)']);
    const catTotals = {};
    expRows.forEach((row) => {
      catTotals[row.category] = (catTotals[row.category] || 0) + row.amount;
    });
    const catList = Object.keys(catTotals)
      .map((name) => ({ name, amount: round2(catTotals[name]), kind: 'sumif' }))
      .sort((a, b) => b.amount - a.amount);
    if (subMonthlyActive > 0) {
      catList.push({ name: 'Abonelikler', amount: subMonthlyActive, kind: 'subs' });
      catList.sort((a, b) => b.amount - a.amount);
    }
    const catStart = r;
    if (catList.length === 0) {
      for (let c = 1; c <= 3; c++) put(wsD, r, c, null, { fill: COLOR.zebra });
      mergeSkip(wsD, r, 1, r, 3);
      const cc = wsD.getCell(r, 1);
      cc.value = 'Henüz gider kaydı bulunmuyor';
      cc.font = baseFont({ italic: true, color: { argb: COLOR.muted } });
      cc.alignment = { horizontal: 'center', vertical: 'middle' };
      wsD.getRow(r).height = 26;
      r++;
    }
    catList.forEach((cat, i) => {
      const z = i % 2 === 1;
      const bg = z ? COLOR.zebra : COLOR.white;
      put(wsD, r, 1, cat.name, { fill: bg, align: { horizontal: 'left', indent: 1 } });
      const formula =
        cat.kind === 'subs'
          ? 'IFERROR(' + subTotalRef + ',0)'
          : 'IFERROR(SUMIF(' + expRng('C') + ',' + critEq(cat.name) + ',' + expRng('F') + '),0)';
      put(wsD, r, 2, { formula, result: cat.amount }, {
        fill: bg,
        numFmt: moneyFmt,
        align: { horizontal: 'right' },
      });
      put(wsD, r, 3, { formula: 'IFERROR(B' + r + '/' + totalExpenseCellRef + ',0)', result: totalExpense > 0 ? cat.amount / totalExpense : 0 }, {
        fill: bg,
        numFmt: pctFmt,
        align: { horizontal: 'right' },
      });
      wsD.getRow(r).height = 24;
      r++;
    });
    if (catList.length > 0) {
      const catEnd = r - 1;
      const catSum = catList.reduce((s, c) => s + c.amount, 0);
      for (let c = 1; c <= 3; c++) {
        put(wsD, r, c, null, { fill: COLOR.slate, font: baseFont({ bold: true, color: { argb: COLOR.white } }) });
      }
      wsD.getCell(r, 1).value = 'Toplam';
      wsD.getCell(r, 1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      wsD.getCell(r, 2).value = { formula: 'IFERROR(SUM(B' + catStart + ':B' + catEnd + '),0)', result: round2(catSum) };
      wsD.getCell(r, 2).numFmt = moneyFmt;
      wsD.getCell(r, 2).alignment = { horizontal: 'right', vertical: 'middle' };
      wsD.getCell(r, 3).value = {
        formula: 'IFERROR(SUM(C' + catStart + ':C' + catEnd + '),0)',
        result: totalExpense > 0 ? catSum / totalExpense : 0,
      };
      wsD.getCell(r, 3).numFmt = pctFmt;
      wsD.getCell(r, 3).alignment = { horizontal: 'right', vertical: 'middle' };
      wsD.getRow(r).height = 26;
      r++;
    }
    wsD.getRow(r).height = 14;
    r++;

    // Etiket Dağılımı (Planlı / Keyfi / Zorunlu)
    sectionTitle('Etiket Dağılımı (Planlı / Keyfi / Zorunlu)');
    tableHeader(['Etiket', 'Tutar', 'Pay (%)']);
    const tagTotals = {};
    expRows.forEach((row) => {
      tagTotals[row.tag] = (tagTotals[row.tag] || 0) + row.amount;
    });
    const coreTags = ['Planlı', 'Keyfi', 'Zorunlu'];
    const tagNames = coreTags.slice();
    (state.tags || []).forEach((t) => {
      if (t && t.name && tagNames.indexOf(t.name) < 0 && (tagTotals[t.name] || 0) > 0) tagNames.push(t.name);
    });
    Object.keys(tagTotals).forEach((n) => {
      if (n !== 'Etiketsiz' && tagNames.indexOf(n) < 0) tagNames.push(n);
    });
    tagNames.push('Etiketsiz');
    tagNames.forEach((name, i) => {
      const z = i % 2 === 1;
      const bg = z ? COLOR.zebra : COLOR.white;
      const amt = round2(tagTotals[name] || 0);
      put(wsD, r, 1, name, { fill: bg, align: { horizontal: 'left', indent: 1 } });
      put(wsD, r, 2, {
        formula: 'IFERROR(SUMIF(' + expRng('D') + ',' + critEq(name) + ',' + expRng('F') + '),0)',
        result: amt,
      }, { fill: bg, numFmt: moneyFmt, align: { horizontal: 'right' } });
      put(wsD, r, 3, {
        formula: 'IFERROR(B' + r + '/SUM(' + expRng('F') + '),0)',
        result: expSum > 0 ? amt / expSum : 0,
      }, { fill: bg, numFmt: pctFmt, align: { horizontal: 'right' } });
      wsD.getRow(r).height = 24;
      r++;
    });
    for (let c = 1; c <= 3; c++) put(wsD, r, c, null, { fill: COLOR.white });
    mergeSkip(wsD, r, 1, r, 3);
    const noteC = wsD.getCell(r, 1);
    noteC.value = 'Yüzdeler Giderler sekmesi toplamına göredir (abonelikler etiketsizdir).';
    noteC.font = baseFont({ italic: true, size: 10, color: { argb: COLOR.muted } });
    noteC.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsD.getRow(r).height = 22;
    r++;
    wsD.getRow(r).height = 14;
    r++;

    // Birikim, Hedef & Borç Özeti (Faz 6-8 uyumu; mevcut KPI/formülleri bozmaz)
    sectionTitle('Birikim, Hedef & Borç Özeti');
    tableHeader(['Kalem', 'Tutar', 'Detay']);
    const bufAssetType = (state.buffer && state.buffer.assetType) || 'TRY';
    const bufAssetNote =
      bufAssetType !== 'TRY' && App.Utils.formatAssetAmount
        ? 'Varlık: ' + App.Utils.formatAssetAmount(bufAssetType, state.buffer.assetAmount, { unmasked: true }) + ' (canlı kur)'
        : 'Kıt günler yedek fonu (Nakit TL)';
    const gSum = snap.goalsSummary || { count: 0, totalSavedTry: 0, totalTargetTry: 0, overallPct: 0 };
    const dSum = snap.debtsSummary || { activeCount: 0, totalRemainingTry: 0, monthlyPlannedTry: 0, estimatedMonths: null };
    const nwSum = snap.netWorthSummary || {
      netWorthTry: 0,
      totalAssetsTry: 0,
      totalLiabilitiesTry: 0,
      accountsTotalTry: 0,
      creditCardDebtsTry: 0,
      pendingReceivablesTry: 0,
      includeJars: true,
      allocation: { tryPct: 0, fxPct: 0, goldPct: 0, total: 0 },
    };
    const accSum = snap.accountsSummary || { count: 0, items: [], creditCardAccounts: [] };
    const recSum = snap.receivablesSummary || { openCount: 0, openTotalTry: 0, openItems: [] };
    const pendingRecTry = Number(nwSum.pendingReceivablesTry != null ? nwSum.pendingReceivablesTry : recSum.openTotalTry) || 0;
    const extraSummaryRows = [
      {
        label: 'Net Servet (Eldeki Varlıklar − Toplam Borç)',
        value: conv(nwSum.netWorthTry),
        note:
          'Eldeki Varlık: ' +
          conv(nwSum.totalAssetsTry).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
          ' ' +
          sym +
          ' − Borç: ' +
          conv(nwSum.totalLiabilitiesTry).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
          ' ' +
          sym +
          (nwSum.includeJars ? ' (Kavanozlar dahil)' : ' (Kavanozlar hariç)') +
          (pendingRecTry > 0
            ? ' · Ayrıca bekleyen alacak: ' +
              conv(pendingRecTry).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
              ' ' +
              sym
            : ''),
        color: nwSum.netWorthTry < 0 ? 'FFB91C1C' : COLOR.okFg,
      },
      {
        label: 'Hesaplar & Yatırımlar Toplamı',
        value: conv(nwSum.accountsTotalTry),
        note:
          accSum.count > 0
            ? accSum.count + ' hesap/kart' + (nwSum.allocation.total > 0 ? ' · TL %' + nwSum.allocation.tryPct + ', Döviz %' + nwSum.allocation.fxPct + ', Altın %' + nwSum.allocation.goldPct : '')
            : 'Kayıtlı hesap yok',
        color: COLOR.accent,
      },
      {
        label: 'Kredi Kartı Toplam Yükümlülük',
        value: conv(nwSum.creditCardDebtsTry),
        note:
          accSum.creditCardAccounts.length > 0
            ? accSum.creditCardAccounts.length +
              ' kredi kartı' +
              ((accSum.creditCardFutureInstallmentsTry || 0) > 0
                ? ' · Dönem borcu: ' +
                  conv(accSum.creditCardCurrentDebtsTry || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 }) +
                  ' ' +
                  sym +
                  ' + Gelecek taksit: ' +
                  conv(accSum.creditCardFutureInstallmentsTry || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 }) +
                  ' ' +
                  sym
                : '')
            : 'Kayıtlı kredi kartı yok',
        color: nwSum.creditCardDebtsTry > 0 ? 'FFB91C1C' : COLOR.muted,
      },
      {
        label: 'Bekleyen Alacaklar (Net Servete Dahil Değil)',
        value: conv(pendingRecTry),
        note:
          recSum.openCount > 0
            ? recSum.openCount + ' açık kayıt · Tahsil edilince ilgili hesaba ve varlıklara eklenir'
            : 'Tahsil edilmeyi bekleyen alacak yok',
        color: COLOR.muted,
      },
      {
        label: 'Tampon Kavanozu (Güncel)',
        value: bufferBalance,
        note: bufAssetNote,
        color: COLOR.okFg,
      },
      {
        label: 'Hedef Kavanozları (Biriken)',
        value: conv(gSum.totalSavedTry),
        note:
          gSum.count > 0
            ? gSum.count + ' hedef · Toplam hedef: ' + conv(gSum.totalTargetTry).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + sym + ' (%' + gSum.overallPct + ')'
            : 'Kayıtlı hedef kavanozu yok',
        color: COLOR.accent,
      },
      {
        label: 'Aktif Borçlar (Toplam Kalan)',
        value: conv(dSum.totalRemainingTry),
        note:
          dSum.activeCount > 0
            ? dSum.activeCount + ' aktif borç · Aylık planlanan: ' + conv(dSum.monthlyPlannedTry).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + sym + (dSum.estimatedMonths ? ' (~' + dSum.estimatedMonths + ' ay)' : '')
            : 'Aktif borç kaydı yok',
        color: dSum.activeCount > 0 ? 'FFB91C1C' : COLOR.muted,
      },
    ];
    extraSummaryRows.forEach((item, i) => {
      const z = i % 2 === 1;
      const bg = z ? COLOR.zebra : COLOR.white;
      put(wsD, r, 1, item.label, { fill: bg, font: baseFont({ bold: true }), align: { horizontal: 'left', indent: 1 } });
      put(wsD, r, 2, item.value, {
        fill: bg,
        numFmt: moneyFmt,
        font: baseFont({ bold: true, color: { argb: item.color } }),
        align: { horizontal: 'right' },
      });
      put(wsD, r, 3, item.note, {
        fill: bg,
        font: baseFont({ size: 10, color: { argb: COLOR.muted } }),
        align: { horizontal: 'left', indent: 1 },
      });
      wsD.getRow(r).height = 24;
      r++;
    });

    applyAutoWidths(wsD, 3, { minWidths: { 1: 30, 2: 22, 3: 44 } });
    setupPrint(wsD, { titlesRow: false });

    // ---------- 6. VARLIK & KARTLAR SEKMESİ (Faz 10) ----------
    const wsAcc = wb.addWorksheet(SHEET.acc, { views: [{ state: 'frozen', ySplit: 1, showGridLines: true }] });
    const accHeaders = ['Tür', 'Hesap / Kart / Alacak', 'Detay', 'Güncel Değer (' + sym + ')', 'Durum'];
    accHeaders.forEach((h, i) => {
      put(wsAcc, 1, i + 1, h, {
        fill: COLOR.navy,
        font: baseFont({ bold: true, color: { argb: COLOR.white } }),
        align: { horizontal: i === 3 ? 'right' : i === 4 ? 'center' : 'left', indent: i === 3 || i === 4 ? 0 : 1 },
      });
    });
    wsAcc.getRow(1).height = 28;

    const accTypeLabels = { bank: 'Vadesiz Banka', cash: 'Nakit Cüzdan', investment: 'Yatırım / Birikim', credit_card: 'Kredi Kartı' };
    let ar = 2;
    (accSum.items || []).forEach((acc, idx) => {
      const z = idx % 2 === 1;
      const isCc = acc.type === 'credit_card';
      const ccTotalUsed = isCc ? (Number(acc.totalUsedLimitTry) || Number(acc.debtTry) || 0) : 0;
      const valDisp = isCc ? -conv(ccTotalUsed) : conv(acc.liveValueTry);
      const det = isCc
        ? 'Limit: ' +
          conv(acc.limitTry).toLocaleString('tr-TR', { maximumFractionDigits: 0 }) +
          ' ' +
          sym +
          ' · Kesim: ' +
          acc.statementDay +
          ' · Son Ödeme: ' +
          acc.dueDay +
          ((acc.futureInstallmentsTry || 0) > 0
            ? ' · Gelecek taksit blokesi: ' +
              conv(acc.futureInstallmentsTry).toLocaleString('tr-TR', { maximumFractionDigits: 0 }) +
              ' ' +
              sym
            : '')
        : acc.type === 'investment' && acc.assetType !== 'TRY'
        ? App.Utils.formatAssetAmount(acc.assetType, acc.assetAmount, { unmasked: true }) + ' (canlı kur)'
        : 'Aktif hesap';
      styleDataCell(wsAcc, ar, 1, accTypeLabels[acc.type] || 'Hesap', z, 'text');
      styleDataCell(wsAcc, ar, 2, acc.name, z, 'text');
      styleDataCell(wsAcc, ar, 3, det, z, 'text');
      styleDataCell(wsAcc, ar, 4, valDisp, z, 'amount', moneyFmt);
      styleStatusCell(wsAcc, ar, 5, isCc ? (ccTotalUsed > 0 ? 'Sıradaki' : 'Ödendi') : 'Alındı');
      wsAcc.getRow(ar).height = 24;
      ar++;
      if (isCc && Array.isArray(acc.cardInstallments) && acc.cardInstallments.length > 0) {
        acc.cardInstallments.forEach((ci) => {
          const cz = ar % 2 === 1;
          const cDet =
            acc.name +
            ' · ' +
            ci.currentInstallment +
            '/' +
            ci.installmentCount +
            ' taksit · ' +
            conv(ci.monthlyAmountTry).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) +
            ' ' +
            sym +
            '/ay';
          styleDataCell(wsAcc, ar, 1, 'Kart Taksiti', cz, 'text');
          styleDataCell(wsAcc, ar, 2, ci.title, cz, 'text');
          styleDataCell(wsAcc, ar, 3, cDet, cz, 'text');
          styleDataCell(wsAcc, ar, 4, -conv(ci.futureBlockedTry || 0), cz, 'amount', moneyFmt);
          styleStatusCell(wsAcc, ar, 5, (ci.remainingInstallments || 0) > 0 ? 'Sıradaki' : 'Ödendi');
          wsAcc.getRow(ar).height = 22;
          ar++;
        });
      }
    });
    (recSum.openItems || []).forEach((rec) => {
      const z = ar % 2 === 1;
      styleDataCell(wsAcc, ar, 1, 'Alacak', z, 'text');
      styleDataCell(wsAcc, ar, 2, rec.title, z, 'text');
      styleDataCell(wsAcc, ar, 3, rec.expectedDate ? 'Beklenen: ' + rec.expectedDate : 'Açık alacak', z, 'text');
      styleDataCell(wsAcc, ar, 4, conv(rec.amountTry), z, 'amount', moneyFmt);
      styleStatusCell(wsAcc, ar, 5, 'Bekleniyor');
      wsAcc.getRow(ar).height = 24;
      ar++;
    });
    if (ar === 2) {
      for (let c = 1; c <= 5; c++) put(wsAcc, ar, c, null, { fill: COLOR.zebra });
      mergeSkip(wsAcc, ar, 1, ar, 5);
      const ec = wsAcc.getCell(ar, 1);
      ec.value = 'Henüz kayıtlı hesap, kredi kartı veya açık alacak bulunmuyor';
      ec.font = baseFont({ italic: true, color: { argb: COLOR.muted } });
      ec.alignment = { horizontal: 'center', vertical: 'middle' };
      wsAcc.getRow(ar).height = 26;
      ar++;
    }
    applyAutoWidths(wsAcc, 5, { minWidths: { 1: 18, 2: 24, 3: 36, 4: 18, 5: 14 } });
    setupPrint(wsAcc, { titlesRow: true });

    return wb;
  }

  function triggerDownload(filename, buffer) {
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  const EXCELJS_SRC = './src/vendor/exceljs.min.js';
  let excelJsLoadPromise = null;

  function ensureExcelJs() {
    if (global.ExcelJS) return Promise.resolve(global.ExcelJS);
    if (excelJsLoadPromise) return excelJsLoadPromise;
    excelJsLoadPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-exceljs-loader="1"]');
      if (existing) {
        existing.addEventListener('load', () =>
          global.ExcelJS ? resolve(global.ExcelJS) : reject(new Error('Excel kütüphanesi başlatılamadı.'))
        );
        existing.addEventListener('error', () => {
          excelJsLoadPromise = null;
          reject(new Error('Excel kütüphanesi (exceljs) yüklenemedi.'));
        });
        return;
      }
      const script = document.createElement('script');
      script.src = EXCELJS_SRC;
      script.async = true;
      script.dataset.exceljsLoader = '1';
      script.onload = () => {
        if (global.ExcelJS) {
          resolve(global.ExcelJS);
        } else {
          excelJsLoadPromise = null;
          reject(new Error('Excel kütüphanesi (exceljs) yüklenemedi.'));
        }
      };
      script.onerror = () => {
        excelJsLoadPromise = null;
        script.remove();
        reject(new Error('Excel kütüphanesi (exceljs) yüklenemedi. Dosya yolunu kontrol edin.'));
      };
      document.head.appendChild(script);
    });
    return excelJsLoadPromise;
  }

  async function exportReport() {
    await ensureExcelJs();
    const wb = buildWorkbook();
    const buffer = await wb.xlsx.writeBuffer();
    const filename = 'Denkva-Rapor-' + App.Utils.getTodayIso() + '.xlsx';
    triggerDownload(filename, buffer);
    return filename;
  }

  App.ExcelExport = { buildWorkbook, exportReport, ensureExcelJs, SHEET };
})(window);
