/* ==========================================================================
   MaaşAkışı - Profesyonel Excel (.xlsx) Rapor Dışa Aktarımı (ExcelJS)
   5 sekme: Özet Dashboard · Gelirler · Giderler · Abonelikler · Dönem Arşivi
   Tüm tutarlar aktif para birimine (TRY / USD / EUR) merkezi motordan çevrilir.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const getIntlLocale = () => (App.I18n ? App.I18n.getIntlLocale() : 'tr-TR');

  function getSheetNames() {
    return {
      dash: tt('excel.sheetDash'),
      inc: tt('excel.sheetInc'),
      exp: tt('excel.sheetExp'),
      sub: tt('excel.sheetSub'),
      arc: tt('excel.sheetArc'),
      acc: tt('excel.sheetAcc'),
    };
  }

  function getStatusLabels() {
    return {
      received: tt('excel.statusReceived'),
      expected: tt('excel.statusExpected'),
      paid: tt('excel.statusPaid'),
      upcoming: tt('excel.statusUpcoming'),
      passive: tt('excel.statusPassive'),
    };
  }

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

  const CUR_SYMBOL = { TRY: '₺', USD: '$', EUR: '€', RUB: '₽' };

  function getPlanName(modelId) {
    const k = 'excel.planNames.' + modelId;
    const v = tt(k);
    return v !== k ? v : modelId;
  }

  function getFreqLabel(freq) {
    const k = 'excel.freq.' + freq;
    const v = tt(k);
    return v !== k ? v : tt('excel.freq.monthly');
  }

  function getWeekendRuleLabel(rule) {
    const k = 'excel.weekendRule.' + rule;
    const v = tt(k);
    return v !== k ? v : rule;
  }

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

  function statusStyle(text, st) {
    const s = st || getStatusLabels();
    if (text === s.received || text === s.paid) {
      return { fill: COLOR.okBg, fg: COLOR.okFg };
    }
    if (text === s.expected || text === s.upcoming) {
      return { fill: COLOR.pendBg, fg: COLOR.pendFg };
    }
    if (text === s.passive) {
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
            v.toLocaleString(getIntlLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).length + 2;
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

  function styleStatusCell(ws, r, c, text, st) {
    const style = statusStyle(text, st);
    const cell = put(ws, r, c, text, {
      fill: style ? style.fill : COLOR.white,
      font: baseFont({ bold: true, color: { argb: style ? style.fg : COLOR.text } }),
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
  function collectIncomeRows(state, conv, code, st) {
    const CF = App.Cashflow;
    const loc = getIntlLocale();
    const rows = [];
    CF.getActiveIncomeEntries(state).forEach((item) => {
      const monthlyTry = CF.getMonthlyNormalizedTry(item);
      if (!(monthlyTry > 0)) return;
      const occ = CF.getNextIncomeOccurrence(item);
      const freq = item.frequency || 'monthly';
      const isVar = item.amountType === 'variable';
      const notes = [];
      if (item.isPrimary) notes.push(tt('excel.primaryIncome'));
      if (isVar && (Number(item.minAmountTry) > 0 || Number(item.maxAmountTry) > 0)) {
        const f = (n) => conv(n).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        notes.push(tt('excel.rangeNote', { min: f(item.minAmountTry), max: f(item.maxAmountTry), code }));
      }
      if (freq === 'weekly') notes.push(tt('excel.monthlyEqWeekly'));
      else if (freq === 'biweekly') notes.push(tt('excel.monthlyEqBiweekly'));
      else if (freq === 'yearly') notes.push(tt('excel.monthlyEqYearly'));
      if (item.weekendRule && item.weekendRule !== 'none') {
        notes.push(tt('excel.weekendNote', { rule: getWeekendRuleLabel(item.weekendRule) }));
      }
      rows.push({
        date: localDateToUtc(occ.date),
        title: item.title || tt('excel.incomeFallback'),
        type: getFreqLabel(freq) + ' · ' + (isVar ? tt('excel.typeVariable') : tt('excel.typeFixed')),
        status: item.status === 'expected' ? st.expected : st.received,
        amount: conv(monthlyTry),
        note: notes.join(' · '),
      });
    });
    rows.sort((a, b) => a.date - b.date);
    return rows;
  }

  function collectExpenseRows(state, conv, st) {
    const rows = [];
    const untagged = tt('excel.untagged');
    (state.expenses || []).forEach((e) => {
      const amt = Number(e.amountTry) || 0;
      if (amt <= 0) return;
      const cat = App.Store.getCategoryById(e.categoryId);
      const catName =
        App.I18n && App.I18n.translateCategoryName ? App.I18n.translateCategoryName(cat) : cat.name;
      const tag = App.Store.getTagById(e.tagId);
      const tagName = tag
        ? App.I18n && App.I18n.translateTagName
          ? App.I18n.translateTagName(tag)
          : tag.name
        : untagged;
      rows.push({
        date: isoToUtcDate(e.date) || localDateToUtc(new Date()),
        title: e.title || tt('excel.expenseFallback'),
        category: catName,
        tag: tagName,
        status: e.status === 'upcoming' ? st.upcoming : st.paid,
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
            (i.title || tt('excel.fixedFallback')) +
            ' ' +
            (i.type === 'installment'
              ? tt('excel.instSuffix', { rem: i.remainingMonths, total: i.totalMonths })
              : tt('excel.fixedSuffix')),
          category: tt('excel.catFixedInstallments'),
          tag: untagged,
          status: i.paymentStatus === 'paid' ? st.paid : st.upcoming,
          amount: conv(amt),
        });
      });
    }
    rows.sort((a, b) => a.date - b.date);
    return rows;
  }

  function collectSubscriptionRows(state, conv, st) {
    const loc = getIntlLocale();
    const rows = [];
    (state.subscriptions || []).forEach((s) => {
      const amt = Number(s.amountTry) || 0;
      const isYearly = s.billingCycle === 'yearly';
      const day = Math.min(31, Math.max(1, Number(s.renewalDay) || 1));
      const mIdx = Math.min(12, Math.max(1, Number(s.renewalMonth) || 1)) - 1;
      let status = st.upcoming;
      if (!s.active) status = st.passive;
      else if (s.paymentStatus === 'paid') status = st.paid;
      rows.push({
        name: s.name || tt('excel.subFallback'),
        period: isYearly ? tt('excel.periodYearly') : tt('excel.periodMonthly'),
        dayText: isYearly
          ? new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long' }).format(new Date(2026, mIdx, day))
          : tt('excel.dayOfMonth', { day }),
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
      throw new Error(tt('excel.errExcelJsMissing'));
    }

    const S = getSheetNames();
    const st = getStatusLabels();
    const loc = getIntlLocale();
    const state = App.Store.getState();
    const snap = App.Hub.getSnapshot();
    const code = CUR_SYMBOL[state.currency] ? state.currency : 'TRY';
    const sym = CUR_SYMBOL[code];
    const moneyFmt = '#,##0.00 "' + sym + '";[Red]-#,##0.00 "' + sym + '"';
    const pctFmt = '0.0%';
    const conv = (tryAmount) => round2(App.Utils.fromTry(tryAmount, code, state.rates));

    const incRows = collectIncomeRows(state, conv, code, st);
    const expRows = collectExpenseRows(state, conv, st);
    const subRows = collectSubscriptionRows(state, conv, st);
    const history = Array.isArray(state.periodHistory) ? state.periodHistory : [];

    const wb = new global.ExcelJS.Workbook();
    wb.creator = 'Denkva v2';
    wb.lastModifiedBy = 'Denkva v2';
    wb.created = new Date();
    wb.modified = new Date();
    wb.title = tt('excel.wbTitle');

    const wsD = wb.addWorksheet(S.dash, {
      properties: { tabColor: { argb: COLOR.accent } },
      views: [{ showGridLines: false }],
    });
    const wsI = wb.addWorksheet(S.inc, {
      properties: { tabColor: { argb: 'FF16A34A' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    const wsE = wb.addWorksheet(S.exp, {
      properties: { tabColor: { argb: 'FFDC2626' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    const wsS = wb.addWorksheet(S.sub, {
      properties: { tabColor: { argb: 'FF6366F1' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    const wsA = wb.addWorksheet(S.arc, {
      properties: { tabColor: { argb: 'FF64748B' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    // ===== Sekme 2: Gelirler =====
    writeHeaderRow(wsI, [
      tt('excel.hdrDate'),
      tt('excel.hdrTitle'),
      tt('excel.hdrType'),
      tt('excel.hdrStatus'),
      tt('excel.hdrAmount'),
      tt('excel.hdrCurrency'),
      tt('excel.hdrNote'),
    ]);
    let incSum = 0;
    let incReceived = 0;
    let incExpected = 0;
    if (incRows.length === 0) {
      placeholderRow(wsI, 2, 7, tt('excel.emptyIncome'));
    }
    incRows.forEach((row, i) => {
      const r = 2 + i;
      const z = i % 2 === 1;
      styleDataCell(wsI, r, 1, row.date, z, 'center', 'yyyy-mm-dd');
      styleDataCell(wsI, r, 2, row.title, z, 'text');
      styleDataCell(wsI, r, 3, row.type, z, 'text');
      styleStatusCell(wsI, r, 4, row.status, st);
      styleDataCell(wsI, r, 5, row.amount, z, 'amount', moneyFmt);
      styleDataCell(wsI, r, 6, code, z, 'center');
      const noteCell = styleDataCell(wsI, r, 7, row.note || '', z, 'text');
      const long = (row.note || '').length > 76;
      if (long) noteCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1, wrapText: true };
      wsI.getRow(r).height = long ? 40 : 24;
      incSum += row.amount;
      if (row.status === st.received) incReceived += row.amount;
      else incExpected += row.amount;
    });
    const incLast = Math.max(2, 1 + incRows.length);
    const incTotalRow = incLast + 1;
    styleTotalRow(wsI, incTotalRow, 7, 4, tt('excel.grandTotal'));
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
    writeHeaderRow(wsE, [
      tt('excel.hdrDate'),
      tt('excel.hdrTitle'),
      tt('excel.hdrCategory'),
      tt('excel.hdrTag'),
      tt('excel.hdrStatus'),
      tt('excel.hdrAmount'),
      tt('excel.hdrCurrency'),
    ]);
    let expSum = 0;
    let expPaid = 0;
    let expUpcoming = 0;
    if (expRows.length === 0) {
      placeholderRow(wsE, 2, 7, tt('excel.emptyExpenses'));
    }
    expRows.forEach((row, i) => {
      const r = 2 + i;
      const z = i % 2 === 1;
      styleDataCell(wsE, r, 1, row.date, z, 'center', 'yyyy-mm-dd');
      styleDataCell(wsE, r, 2, row.title, z, 'text');
      styleDataCell(wsE, r, 3, row.category, z, 'text');
      styleDataCell(wsE, r, 4, row.tag, z, 'text');
      styleStatusCell(wsE, r, 5, row.status, st);
      styleDataCell(wsE, r, 6, row.amount, z, 'amount', moneyFmt);
      styleDataCell(wsE, r, 7, code, z, 'center');
      wsE.getRow(r).height = 24;
      expSum += row.amount;
      if (row.status === st.paid) expPaid += row.amount;
      else expUpcoming += row.amount;
    });
    const expLast = Math.max(2, 1 + expRows.length);
    const expTotalRow = expLast + 1;
    styleTotalRow(wsE, expTotalRow, 7, 5, tt('excel.grandTotal'));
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
    writeHeaderRow(wsS, [
      tt('excel.hdrSubName'),
      tt('excel.hdrPeriod'),
      tt('excel.hdrPayDay'),
      tt('excel.hdrStatus'),
      tt('excel.hdrMonthlyCost'),
      tt('excel.hdrYearlyCost'),
      tt('excel.hdrCurrency'),
    ]);
    let subMonthlyActive = 0;
    let subYearlyActive = 0;
    let subPaid = 0;
    let subUpcoming = 0;
    if (subRows.length === 0) {
      placeholderRow(wsS, 2, 7, tt('excel.emptySubs'));
      wsS.getCell(2, 2).value = null;
      wsS.getCell(2, 1).value = tt('excel.emptySubs');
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
      styleStatusCell(wsS, r, 4, row.status, st);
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
      if (row.status !== st.passive) {
        subMonthlyActive += monthly;
        subYearlyActive += yearly;
        if (row.status === st.paid) subPaid += monthly;
        else subUpcoming += monthly;
      }
    });
    const subLast = Math.max(2, 1 + subRows.length);
    const subTotalRow = subLast + 1;
    styleTotalRow(wsS, subTotalRow, 7, 4, tt('excel.totalActiveSubs'));
    const passiveCritNeq = '"<>' + String(st.passive).replace(/"/g, '""') + '"';
    const subTotM = wsS.getCell(subTotalRow, 5);
    subTotM.value = {
      formula: 'SUMIF(D2:D' + subLast + ',' + passiveCritNeq + ',E2:E' + subLast + ')',
      result: subMonthlyActive,
    };
    subTotM.numFmt = moneyFmt;
    subTotM.alignment = { horizontal: 'right', vertical: 'middle' };
    const subTotY = wsS.getCell(subTotalRow, 6);
    subTotY.value = {
      formula: 'SUMIF(D2:D' + subLast + ',' + passiveCritNeq + ',F2:F' + subLast + ')',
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
      tt('excel.hdrArcPeriod'),
      tt('excel.hdrArcIncome'),
      tt('excel.hdrArcExpense'),
      tt('excel.hdrArcNet'),
      tt('excel.hdrArcRealization'),
      tt('excel.hdrArcTopCat'),
      tt('excel.hdrArcEndBuffer'),
    ]);
    if (history.length === 0) {
      for (let c = 1; c <= 7; c++) put(wsA, 2, c, null, { fill: COLOR.zebra });
      mergeSkip(wsA, 2, 1, 2, 7);
      const info = wsA.getCell(2, 1);
      info.value = tt('excel.emptyArchive');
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
        styleDataCell(wsA, r, 1, rep.label || tt('excel.periodFallback'), z, 'text');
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
    const goldRateFmt = goldRateNum.toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const usdRateFmt = Number(state.rates.USD).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const eurRateFmt = Number(state.rates.EUR).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rubRateFmt = (Number(state.rates && state.rates.RUB) || App.Defaults.DEFAULT_RATES.RUB || 0.36).toLocaleString(loc, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
    const rateText =
      code === 'TRY'
        ? 'TRY (₺) · ' + tt('excel.goldRateUnit', { rate: goldRateFmt })
        : code +
          ' (' +
          sym +
          ') · 1 USD = ' +
          usdRateFmt +
          ' ₺ · 1 EUR = ' +
          eurRateFmt +
          ' ₺' +
          (code === 'RUB' ? ' · 1 RUB = ' + rubRateFmt + ' ₺' : '') +
          ' · ' +
          tt('excel.goldRateUnit', { rate: goldRateFmt });

    // Başlık bloğu
    for (let c = 1; c <= 3; c++) put(wsD, 1, c, null, { fill: COLOR.navy });
    mergeSkip(wsD, 1, 1, 1, 3);
    const t1 = wsD.getCell(1, 1);
    t1.value = tt('excel.dashTitle');
    t1.font = baseFont({ bold: true, size: 18, color: { argb: COLOR.white } });
    t1.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsD.getRow(1).height = 42;

    for (let c = 1; c <= 3; c++) put(wsD, 2, c, null, { fill: COLOR.slate });
    mergeSkip(wsD, 2, 1, 2, 3);
    const t2 = wsD.getCell(2, 1);
    t2.value = tt('excel.dashSubtitle');
    t2.font = baseFont({ italic: true, size: 10, color: { argb: 'FFCBD5E1' } });
    t2.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsD.getRow(2).height = 24;
    wsD.getRow(3).height = 10;

    const monthYearLabel = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric' }).format(now);
    const metaRows = [
      [
        tt('excel.metaPeriod'),
        tt('excel.metaPeriodVal', { monthYear: monthYearLabel, day: state.payday }),
      ],
      [
        tt('excel.metaCycle'),
        (cycle.daysLeft === 0
          ? tt('excel.metaCycleToday')
          : tt('excel.metaCycleNext', { date: cycle.dateLabel, days: cycle.daysLeft })) +
          ' ' +
          tt('excel.metaCyclePct', { pct: cycle.cycleProgressPct }),
      ],
      [tt('excel.metaExportedAt'), exportedAt],
      [tt('excel.metaCurrency'), rateText],
      [tt('excel.metaPlan'), getPlanName(state.budgetModel)],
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
    sectionTitle(tt('excel.secKpi'));
    tableHeader([tt('excel.hdrMetric'), tt('excel.hdrAmount'), tt('excel.hdrSource')]);
    const kpiStart = r;
    const K = (idx) => kpiStart + idx;
    const incRng = (col) => sheetRef(S.inc) + '!' + col + '2:' + col + incLast;
    const expRng = (col) => sheetRef(S.exp) + '!' + col + '2:' + col + expLast;
    const subRng = (col) => sheetRef(S.sub) + '!' + col + '2:' + col + subLast;
    const subTotalRef = sheetRef(S.sub) + '!E' + subTotalRow;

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
        label: tt('excel.kpiTotalIncome'),
        value: { formula: 'IFERROR(SUM(' + incRng('E') + '),0)', result: round2(incSum) },
        note: tt('excel.kpiTotalIncomeNote'),
        color: COLOR.okFg,
      },
      {
        label: tt('excel.kpiReceivedIncome'),
        value: {
          formula: 'IFERROR(SUMIF(' + incRng('D') + ',' + critEq(st.received) + ',' + incRng('E') + '),0)',
          result: round2(incReceived),
        },
        note: tt('excel.kpiReceivedIncomeNote'),
        color: COLOR.okFg,
      },
      {
        label: tt('excel.kpiExpectedIncome'),
        value: {
          formula: 'IFERROR(SUMIF(' + incRng('D') + ',' + critEq(st.expected) + ',' + incRng('E') + '),0)',
          result: round2(incExpected),
        },
        note: tt('excel.kpiExpectedIncomeNote'),
        color: COLOR.pendFg,
      },
      {
        label: tt('excel.kpiTotalExpense'),
        value: {
          formula: 'IFERROR(SUM(' + expRng('F') + ')+' + subTotalRef + ',0)',
          result: round2(totalExpense),
        },
        note: tt('excel.kpiTotalExpenseNote'),
        color: 'FFB91C1C',
      },
      {
        label: tt('excel.kpiPaidExpense'),
        value: {
          formula:
            'IFERROR(SUMIF(' +
            expRng('E') +
            ',' +
            critEq(st.paid) +
            ',' +
            expRng('F') +
            ')+SUMIF(' +
            subRng('D') +
            ',' +
            critEq(st.paid) +
            ',' +
            subRng('E') +
            '),0)',
          result: round2(paidAll),
        },
        note: tt('excel.kpiPaidExpenseNote'),
        color: COLOR.okFg,
      },
      {
        label: tt('excel.kpiUpcomingExpense'),
        value: {
          formula:
            'IFERROR(SUMIF(' +
            expRng('E') +
            ',' +
            critEq(st.upcoming) +
            ',' +
            expRng('F') +
            ')+SUMIF(' +
            subRng('D') +
            ',' +
            critEq(st.upcoming) +
            ',' +
            subRng('E') +
            '),0)',
          result: round2(upcomingAll),
        },
        note: tt('excel.kpiUpcomingExpenseNote'),
        color: COLOR.pendFg,
      },
      {
        label: tt('excel.kpiBufferJar'),
        value: bufferBalance,
        note: tt('excel.kpiBufferJarNote'),
        color: COLOR.text,
      },
      {
        label: tt('excel.kpiBufferNet'),
        value: bufferNet,
        note: tt('excel.kpiBufferNetNote'),
        color: COLOR.text,
      },
      {
        label: tt('excel.kpiNetBalance'),
        value: {
          formula: 'IFERROR(B' + K(1) + '-B' + K(4) + '-B' + K(5) + '-B' + K(7) + ',0)',
          result: round2(netFree),
        },
        note: tt('excel.kpiNetBalanceNote'),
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
    sectionTitle(tt('excel.secCatSummary'));
    tableHeader([tt('excel.hdrCategory'), tt('excel.hdrAmount'), tt('excel.hdrShare')]);
    const catTotals = {};
    expRows.forEach((row) => {
      catTotals[row.category] = (catTotals[row.category] || 0) + row.amount;
    });
    const catList = Object.keys(catTotals)
      .map((name) => ({ name, amount: round2(catTotals[name]), kind: 'sumif' }))
      .sort((a, b) => b.amount - a.amount);
    if (subMonthlyActive > 0) {
      catList.push({ name: S.sub, amount: subMonthlyActive, kind: 'subs' });
      catList.sort((a, b) => b.amount - a.amount);
    }
    const catStart = r;
    if (catList.length === 0) {
      for (let c = 1; c <= 3; c++) put(wsD, r, c, null, { fill: COLOR.zebra });
      mergeSkip(wsD, r, 1, r, 3);
      const cc = wsD.getCell(r, 1);
      cc.value = tt('excel.emptyExpenses');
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
      wsD.getCell(r, 1).value = tt('excel.rowTotal');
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
    sectionTitle(tt('excel.secTagBreakdown'));
    tableHeader([tt('excel.hdrTag'), tt('excel.hdrAmount'), tt('excel.hdrShare')]);
    const tagTotals = {};
    expRows.forEach((row) => {
      tagTotals[row.tag] = (tagTotals[row.tag] || 0) + row.amount;
    });
    const untaggedLabel = tt('excel.untagged');
    const coreTags = [
      tt('categories.tags.tag_planli'),
      tt('categories.tags.tag_keyfi'),
      tt('categories.tags.tag_zorunlu'),
    ];
    const tagNames = coreTags.slice();
    (state.tags || []).forEach((t) => {
      const tName = t && (App.I18n && App.I18n.translateTagName ? App.I18n.translateTagName(t) : t.name);
      if (tName && tagNames.indexOf(tName) < 0 && (tagTotals[tName] || 0) > 0) tagNames.push(tName);
    });
    Object.keys(tagTotals).forEach((n) => {
      if (n !== untaggedLabel && tagNames.indexOf(n) < 0) tagNames.push(n);
    });
    tagNames.push(untaggedLabel);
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
    noteC.value = tt('excel.tagNote');
    noteC.font = baseFont({ italic: true, size: 10, color: { argb: COLOR.muted } });
    noteC.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsD.getRow(r).height = 22;
    r++;
    wsD.getRow(r).height = 14;
    r++;

    // Birikim, Hedef & Borç Özeti (Faz 6-8 uyumu; mevcut KPI/formülleri bozmaz)
    sectionTitle(tt('excel.secWealthSummary'));
    tableHeader([tt('excel.hdrItem'), tt('excel.hdrAmount'), tt('excel.hdrDetail')]);
    const bufAssetType = (state.buffer && state.buffer.assetType) || 'TRY';
    const bufAssetNote =
      bufAssetType !== 'TRY' && App.Utils.formatAssetAmount
        ? tt('excel.bufAssetLive', {
            asset: App.Utils.formatAssetAmount(bufAssetType, state.buffer.assetAmount, { unmasked: true }),
          })
        : tt('excel.bufAssetCash');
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
        label: tt('excel.sumNetWorth'),
        value: conv(nwSum.netWorthTry),
        note:
          tt('excel.sumNetWorthNote', {
            assets: conv(nwSum.totalAssetsTry).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            liab: conv(nwSum.totalLiabilitiesTry).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            sym,
            jars: nwSum.includeJars ? tt('excel.jarsIncluded') : tt('excel.jarsExcluded'),
          }) +
          (pendingRecTry > 0
            ? tt('excel.pendingRecExtra', {
                amount: conv(pendingRecTry).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                sym,
              })
            : ''),
        color: nwSum.netWorthTry < 0 ? 'FFB91C1C' : COLOR.okFg,
      },
      {
        label: tt('excel.sumAccounts'),
        value: conv(nwSum.accountsTotalTry),
        note:
          accSum.count > 0
            ? tt('excel.sumAccountsCount', { count: accSum.count }) +
              (nwSum.allocation.total > 0
                ? tt('excel.sumAccountsAlloc', {
                    tryPct: nwSum.allocation.tryPct,
                    fxPct: nwSum.allocation.fxPct,
                    goldPct: nwSum.allocation.goldPct,
                  })
                : '')
            : tt('excel.sumAccountsEmpty'),
        color: COLOR.accent,
      },
      {
        label: tt('excel.sumCcLiab'),
        value: conv(nwSum.creditCardDebtsTry),
        note:
          accSum.creditCardAccounts.length > 0
            ? tt('excel.sumCcCount', { count: accSum.creditCardAccounts.length }) +
              ((accSum.creditCardFutureInstallmentsTry || 0) > 0
                ? tt('excel.sumCcSplit', {
                    cur: conv(accSum.creditCardCurrentDebtsTry || 0).toLocaleString(loc, { maximumFractionDigits: 0 }),
                    fut: conv(accSum.creditCardFutureInstallmentsTry || 0).toLocaleString(loc, { maximumFractionDigits: 0 }),
                    sym,
                  })
                : '')
            : tt('excel.sumCcEmpty'),
        color: nwSum.creditCardDebtsTry > 0 ? 'FFB91C1C' : COLOR.muted,
      },
      {
        label: tt('excel.sumPendingRec'),
        value: conv(pendingRecTry),
        note:
          recSum.openCount > 0
            ? tt('excel.sumPendingRecOpen', { count: recSum.openCount })
            : tt('excel.sumPendingRecEmpty'),
        color: COLOR.muted,
      },
      {
        label: tt('excel.sumBufferCurrent'),
        value: bufferBalance,
        note: bufAssetNote,
        color: COLOR.okFg,
      },
      {
        label: tt('excel.sumGoalsSaved'),
        value: conv(gSum.totalSavedTry),
        note:
          gSum.count > 0
            ? tt('excel.sumGoalsNote', {
                count: gSum.count,
                target: conv(gSum.totalTargetTry).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                sym,
                pct: gSum.overallPct,
              })
            : tt('excel.sumGoalsEmpty'),
        color: COLOR.accent,
      },
      {
        label: tt('excel.sumActiveDebts'),
        value: conv(dSum.totalRemainingTry),
        note:
          dSum.activeCount > 0
            ? tt('excel.sumDebtsNote', {
                count: dSum.activeCount,
                monthly: conv(dSum.monthlyPlannedTry).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                sym,
              }) + (dSum.estimatedMonths ? tt('excel.sumDebtsMonths', { months: dSum.estimatedMonths }) : '')
            : tt('excel.sumDebtsEmpty'),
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
    const wsAcc = wb.addWorksheet(S.acc, { views: [{ state: 'frozen', ySplit: 1, showGridLines: true }] });
    const accHeaders = [
      tt('excel.hdrType'),
      tt('excel.hdrAccItem'),
      tt('excel.hdrDetail'),
      tt('excel.hdrAccValue', { sym }),
      tt('excel.hdrStatus'),
    ];
    accHeaders.forEach((h, i) => {
      put(wsAcc, 1, i + 1, h, {
        fill: COLOR.navy,
        font: baseFont({ bold: true, color: { argb: COLOR.white } }),
        align: { horizontal: i === 3 ? 'right' : i === 4 ? 'center' : 'left', indent: i === 3 || i === 4 ? 0 : 1 },
      });
    });
    wsAcc.getRow(1).height = 28;

    const accTypeLabels = {
      bank: tt('excel.accTypeBank'),
      cash: tt('excel.accTypeCash'),
      investment: tt('excel.accTypeInvestment'),
      credit_card: tt('excel.accTypeCreditCard'),
    };
    let ar = 2;
    (accSum.items || []).forEach((acc, idx) => {
      const z = idx % 2 === 1;
      const isCc = acc.type === 'credit_card';
      const ccTotalUsed = isCc ? (Number(acc.totalUsedLimitTry) || Number(acc.debtTry) || 0) : 0;
      const valDisp = isCc ? -conv(ccTotalUsed) : conv(acc.liveValueTry);
      const det = isCc
        ? tt('excel.accCcDetail', {
            limit: conv(acc.limitTry).toLocaleString(loc, { maximumFractionDigits: 0 }),
            sym,
            stmt: acc.statementDay,
            due: acc.dueDay,
          }) +
          ((acc.futureInstallmentsTry || 0) > 0
            ? tt('excel.accCcFutBlock', {
                amount: conv(acc.futureInstallmentsTry).toLocaleString(loc, { maximumFractionDigits: 0 }),
                sym,
              })
            : '')
        : acc.type === 'investment' && acc.assetType !== 'TRY'
        ? tt('excel.accInvLive', {
            asset: App.Utils.formatAssetAmount(acc.assetType, acc.assetAmount, { unmasked: true }),
          })
        : tt('excel.accActive');
      styleDataCell(wsAcc, ar, 1, accTypeLabels[acc.type] || tt('excel.accTypeGeneric'), z, 'text');
      styleDataCell(wsAcc, ar, 2, acc.name, z, 'text');
      styleDataCell(wsAcc, ar, 3, det, z, 'text');
      styleDataCell(wsAcc, ar, 4, valDisp, z, 'amount', moneyFmt);
      styleStatusCell(wsAcc, ar, 5, isCc ? (ccTotalUsed > 0 ? st.upcoming : st.paid) : st.received, st);
      wsAcc.getRow(ar).height = 24;
      ar++;
      if (isCc && Array.isArray(acc.cardInstallments) && acc.cardInstallments.length > 0) {
        acc.cardInstallments.forEach((ci) => {
          const cz = ar % 2 === 1;
          const cDet = tt('excel.accCardInstDetail', {
            card: acc.name,
            cur: ci.currentInstallment,
            total: ci.installmentCount,
            monthly: conv(ci.monthlyAmountTry).toLocaleString(loc, { maximumFractionDigits: 2 }),
            sym,
          });
          styleDataCell(wsAcc, ar, 1, tt('excel.accCardInstType'), cz, 'text');
          styleDataCell(wsAcc, ar, 2, ci.title, cz, 'text');
          styleDataCell(wsAcc, ar, 3, cDet, cz, 'text');
          styleDataCell(wsAcc, ar, 4, -conv(ci.futureBlockedTry || 0), cz, 'amount', moneyFmt);
          styleStatusCell(wsAcc, ar, 5, (ci.remainingInstallments || 0) > 0 ? st.upcoming : st.paid, st);
          wsAcc.getRow(ar).height = 22;
          ar++;
        });
      }
    });
    (recSum.openItems || []).forEach((rec) => {
      const z = ar % 2 === 1;
      styleDataCell(wsAcc, ar, 1, tt('excel.accRecType'), z, 'text');
      styleDataCell(wsAcc, ar, 2, rec.title, z, 'text');
      styleDataCell(
        wsAcc,
        ar,
        3,
        rec.expectedDate ? tt('excel.accRecExpected', { date: rec.expectedDate }) : tt('excel.accRecOpen'),
        z,
        'text'
      );
      styleDataCell(wsAcc, ar, 4, conv(rec.amountTry), z, 'amount', moneyFmt);
      styleStatusCell(wsAcc, ar, 5, st.expected, st);
      wsAcc.getRow(ar).height = 24;
      ar++;
    });
    if (ar === 2) {
      for (let c = 1; c <= 5; c++) put(wsAcc, ar, c, null, { fill: COLOR.zebra });
      mergeSkip(wsAcc, ar, 1, ar, 5);
      const ec = wsAcc.getCell(ar, 1);
      ec.value = tt('excel.emptyAccounts');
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
          global.ExcelJS ? resolve(global.ExcelJS) : reject(new Error(tt('excel.errExcelJsInit')))
        );
        existing.addEventListener('error', () => {
          excelJsLoadPromise = null;
          reject(new Error(tt('excel.errExcelJsLoad')));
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
          reject(new Error(tt('excel.errExcelJsLoad')));
        }
      };
      script.onerror = () => {
        excelJsLoadPromise = null;
        script.remove();
        reject(new Error(tt('excel.errExcelJsPath')));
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

  App.ExcelExport = {
    buildWorkbook,
    exportReport,
    ensureExcelJs,
    get SHEET() {
      return getSheetNames();
    },
  };
})(window);
