/* ==========================================================================
   MaaşAkışı - JSON / CSV Yedekleme ve Geri Yükleme Yardımcıları
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildBackupPayload(state) {
    return {
      app: 'Denkva',
      schemaVersion: App.Migrations ? App.Migrations.CURRENT_SCHEMA_VERSION : 2,
      exportedAt: new Date().toISOString(),
      counts: {
        expenses: (state.expenses || []).length,
        subscriptions: (state.subscriptions || []).length,
        incomeItems: (state.incomeItems || []).length,
        categories: (state.categories || []).length,
        categoryLimits: Object.keys(state.categoryLimits || {}).length,
        goals: (state.goals || []).length,
        debts: (state.debts || []).length,
        accounts: (state.accounts || []).length,
        cardInstallments: (state.cardInstallments || []).length,
        receivables: (state.receivables || []).length,
        lifeEvents: (state.lifeEvents || []).length,
        periodHistory: (state.periodHistory || []).length,
      },
      data: state,
    };
  }

  function exportJson() {
    const state = App.Store.getState();
    const dateStr = App.Utils.getTodayIso();
    const payload = buildBackupPayload(state);
    triggerDownload(
      `denkva-yedek-${dateStr}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    if (App.Store && App.Store.markBackupTimestamp) {
      App.Store.markBackupTimestamp();
    }
  }

  async function exportEncryptedVault(password) {
    if (!App.CryptoBackup) {
      throw new Error('Şifreli yedek modülü yüklenemedi.');
    }
    const state = App.Store.getState();
    const dateStr = App.Utils.getTodayIso();
    const payload = buildBackupPayload(state);
    const encryptedText = await App.CryptoBackup.encryptPayload(payload, password);
    triggerDownload(
      `denkva-yedek-${dateStr}.denkva`,
      encryptedText,
      'application/octet-stream'
    );
    if (App.Store && App.Store.markBackupTimestamp) {
      App.Store.markBackupTimestamp();
    }
  }

  function csvCell(val) {
    const s = String(val == null ? '' : val).replace(/"/g, '""');
    return '"' + s + '"';
  }

  function exportCsv() {
    const state = App.Store.getState();
    const dateStr = App.Utils.getTodayIso();
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const rows = [
      ['Tür', 'Başlık', 'Kategori / Detay', `Tutar (${curr.code})`, 'Tutar (TRY)', 'Tarih / Gün', 'Durum'],
    ];

    // Gelirler
    if (state.incomeMode === 'single') {
      if (state.singleIncomeTry > 0) {
        rows.push([
          'Gelir',
          'Toplam Aylık Gelir',
          'Tek Gelir',
          App.Utils.fromTry(state.singleIncomeTry, state.currency, state.rates).toFixed(2),
          Number(state.singleIncomeTry).toFixed(2),
          `Ayın ${state.payday}. günü`,
          'Aktif',
        ]);
      }
    } else {
      state.incomeItems.forEach((inc) => {
        rows.push([
          'Gelir',
          inc.title,
          inc.isPrimary ? 'Ana Gelir' : 'Ek Gelir',
          App.Utils.fromTry(inc.amountTry, state.currency, state.rates).toFixed(2),
          Number(inc.amountTry).toFixed(2),
          `Ayın ${state.payday}. günü`,
          'Aktif',
        ]);
      });
    }

    // Harcamalar
    state.expenses.forEach((exp) => {
      const cat = App.Store.getCategoryById(exp.categoryId);
      rows.push([
        'Gider',
        exp.title,
        cat.name + (exp.note ? ' - ' + exp.note : ''),
        App.Utils.fromTry(exp.amountTry, state.currency, state.rates).toFixed(2),
        Number(exp.amountTry).toFixed(2),
        exp.date || '',
        'Kayıtlı',
      ]);
    });

    // Abonelikler
    (state.subscriptions || []).forEach((sub) => {
      rows.push([
        'Abonelik',
        sub.name,
        'Aylık Abonelik',
        App.Utils.fromTry(sub.amountTry, state.currency, state.rates).toFixed(2),
        Number(sub.amountTry).toFixed(2),
        `Ayın ${sub.renewalDay}. günü`,
        sub.active ? 'Aktif' : 'Pasif',
      ]);
    });

    // Sabit Gider ve Taksitler
    (state.installments || []).forEach((inst) => {
      const detail =
        inst.type === 'fixed'
          ? 'Aylık Sabit Gider'
          : `Taksit (${inst.remainingMonths}/${inst.totalMonths} ay kaldı)`;
      rows.push([
        inst.type === 'fixed' ? 'Sabit Gider' : 'Taksit',
        inst.title,
        detail,
        App.Utils.fromTry(inst.monthlyAmountTry, state.currency, state.rates).toFixed(2),
        Number(inst.monthlyAmountTry).toFixed(2),
        `Ayın ${inst.dueDay}. günü`,
        inst.active ? 'Aktif' : 'Pasif',
      ]);
    });

    // Hesaplar & Kartlar (Faz 10)
    (state.accounts || []).forEach((acc) => {
      const typeMap = { bank: 'Vadesiz Banka', cash: 'Nakit Cüzdan', investment: 'Yatırım / Birikim', credit_card: 'Kredi Kartı' };
      const isCc = acc.type === 'credit_card';
      const valTry = isCc
        ? -(Number(acc.debtTry) || 0)
        : App.Store.getAccountLiveValueTry
        ? App.Store.getAccountLiveValueTry(acc, state.rates)
        : Number(acc.balanceTry) || 0;
      const detail = isCc
        ? `Limit: ${Number(acc.limitTry || 0).toFixed(0)} TL | Kesim: ${acc.statementDay} | Son Ödeme: ${acc.dueDay}`
        : acc.type === 'investment' && acc.assetType !== 'TRY'
        ? `${acc.assetAmount} ${acc.assetType}`
        : typeMap[acc.type] || 'Hesap';
      rows.push([
        typeMap[acc.type] || 'Hesap',
        acc.name,
        detail,
        App.Utils.fromTry(valTry, state.currency, state.rates).toFixed(2),
        Number(valTry).toFixed(2),
        isCc ? `Ayın ${acc.dueDay}. günü` : '',
        isCc ? (acc.debtTry > 0 ? 'Borçlu' : 'Temiz') : 'Aktif',
      ]);
    });

    // Kredi Kartı Taksit Planları
    (state.cardInstallments || []).forEach((ci) => {
      const card = App.Store.getAccountById ? App.Store.getAccountById(ci.accountId) : null;
      const fut = App.Store.getCardInstallmentFutureBlockedTry
        ? App.Store.getCardInstallmentFutureBlockedTry(ci, state.expenses)
        : 0;
      rows.push([
        'Kart Taksiti',
        ci.title,
        `${card ? card.name + ' · ' : ''}${ci.currentInstallment}/${ci.installmentCount} (${Number(ci.monthlyAmountTry || 0).toFixed(2)} TL/ay)`,
        App.Utils.fromTry(-fut, state.currency, state.rates).toFixed(2),
        (-fut).toFixed(2),
        ci.startPeriod || '',
        (Number(ci.remainingInstallments) || 0) > 0 ? 'Devam Ediyor' : 'Son Taksit',
      ]);
    });

    // Alacaklarım (Faz 10)
    (state.receivables || []).forEach((rec) => {
      rows.push([
        'Alacak',
        rec.title,
        rec.status === 'collected' ? 'Tahsil Edildi' : 'Açık Alacak',
        App.Utils.fromTry(rec.amountTry, state.currency, state.rates).toFixed(2),
        Number(rec.amountTry).toFixed(2),
        rec.expectedDate || '',
        rec.status === 'collected' ? 'Kapalı' : 'Açık',
      ]);
    });

    // Geçmiş Dönem Karneleri (Faz 4 Arşiv)
    (state.periodHistory || []).forEach((rep) => {
      const detail = `Alınan: ${Number(rep.receivedIncomeTry || 0).toFixed(0)} TL | Ödenen: ${Number(rep.paidTry || 0).toFixed(0)} TL | En yüksek: ${rep.topCategoryName || '-'}`;
      rows.push([
        'Dönem Karnesi',
        rep.label || 'Dönem',
        detail,
        App.Utils.fromTry(rep.netChangeTry || 0, state.currency, state.rates).toFixed(2),
        Number(rep.netChangeTry || 0).toFixed(2),
        rep.closedAt || '',
        'Arşiv',
      ]);
    });

    // Excel'de Türkçe karakterlerin düzgün açılması için UTF-8 BOM + noktalı virgül ayırıcı
    const csvContent =
      '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
    triggerDownload(
      `denkva-dokum-${dateStr}.csv`,
      csvContent,
      'text/csv;charset=utf-8'
    );
    if (App.Store && App.Store.markBackupTimestamp) {
      App.Store.markBackupTimestamp();
    }
  }

  function importJsonFile(file, onResult) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onResult(false, 'Dosya boyutu çok büyük (en fazla 5 MB). Mevcut verileriniz korundu.');
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const rawText = String(reader.result || '').trim();
        if (!rawText) {
          onResult(false, 'Seçilen dosya boş. Mevcut verileriniz korundu.');
          return;
        }
        const lowerName = file.name ? file.name.toLowerCase() : '';
        const isVaultFile =
          lowerName.endsWith('.denkva') ||
          lowerName.endsWith('.maas') ||
          (App.CryptoBackup && App.CryptoBackup.isEncryptedVaultText(rawText));
        if (isVaultFile) {
          if (!App.CryptoBackup) {
            onResult(false, 'Şifreli yedek modülü yüklenemedi. Mevcut verileriniz korundu.');
            return;
          }
          App.CryptoBackup.openDecryptImportModal(rawText, file.name, onResult);
          return;
        }
        const parsed = JSON.parse(rawText);
        const exportedAtFallback =
          parsed && typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null;
        if (App.Migrations && App.Migrations.validateImportedPayload) {
          const check = App.Migrations.validateImportedPayload(parsed);
          if (!check.ok) {
            onResult(false, check.error + ' Mevcut verileriniz korundu.');
            return;
          }
          const ok = App.Store.importFullState(check.data, exportedAtFallback);
          onResult(ok, ok ? 'JSON yedeğinden başarıyla geri yüklendi!' : 'Yedek yüklenemedi; mevcut verileriniz korundu.');
          return;
        }
        const candidate = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        const ok = App.Store.importFullState(candidate, exportedAtFallback);
        onResult(ok, ok ? 'JSON yedeğinden başarıyla geri yüklendi!' : 'Yedek yüklenemedi; mevcut verileriniz korundu.');
      } catch (err) {
        onResult(false, 'Dosya bozuk veya geçerli JSON değil. Mevcut verileriniz korundu.');
      }
    };
    reader.onerror = function () {
      onResult(false, 'Dosya okunurken hata oluştu. Mevcut verileriniz korundu.');
    };
    reader.readAsText(file, 'utf-8');
  }

  function formatBackupDateShort(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('tr-TR', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }

  // Duruma duyarlı yedekleme mesajı ({ level: 'good'|'warning', text } | null)
  function getBackupStatusInfo(state) {
    const hasData =
      (state.expenses && state.expenses.length > 0) ||
      (state.subscriptions && state.subscriptions.length > 0) ||
      (state.accounts && state.accounts.length > 0) ||
      (state.receivables && state.receivables.length > 0) ||
      (state.periodHistory && state.periodHistory.length > 0) ||
      Number(state.singleIncomeTry) > 0 ||
      (state.incomeItems && state.incomeItems.some((i) => Number(i.amountTry) > 0));

    // 1. Yeni geri yüklendi ve henüz değişiklik yapılmadı
    if (state.restoredFromBackupAt && !state.dirtySinceBackup) {
      const bkpDate = formatBackupDateShort(state.lastBackupAt);
      return {
        level: 'good',
        badgeText: 'Yedekten geri yüklendi',
        message: bkpDate
          ? `Yedekten geri yüklendi (Yedek tarihi: ${bkpDate}).`
          : 'Yedekten geri yüklendi — verileriniz güncel.',
      };
    }

    // 2. Yedek veya geri yükleme sonrası yeni veri değişikliği yapıldı
    if (state.dirtySinceBackup && (state.restoredFromBackupAt || state.lastBackupAt)) {
      const bkpDate = formatBackupDateShort(state.lastBackupAt);
      return {
        level: 'warning',
        badgeText: bkpDate ? 'Son yedek: ' + bkpDate : 'Değişiklik yapıldı',
        message: 'Yedekten bu yana değişiklik yapıldı — güncel JSON veya şifreli (.denkva) yedek alabilirsin.',
      };
    }

    // 3. Yedek alınmış ve 14 günden eski mi?
    if (state.lastBackupAt) {
      const lastMs = new Date(state.lastBackupAt).getTime();
      const bkpDate = formatBackupDateShort(state.lastBackupAt);
      const daysAgo = Number.isFinite(lastMs)
        ? Math.floor((Date.now() - lastMs) / (1000 * 60 * 60 * 24))
        : 0;
      if (daysAgo >= 14) {
        return {
          level: 'warning',
          badgeText: 'Son yedek: ' + bkpDate,
          message: `Son yedeklemenin üzerinden ${daysAgo} gün geçti — güncel bir yedek alman önerilir.`,
        };
      }
      return {
        level: 'good',
        badgeText: 'Son yedek: ' + bkpDate,
        message: null,
      };
    }

    // 4. Hiç yedek alınmamış
    return {
      level: hasData ? 'warning' : 'empty',
      badgeText: 'Henüz yedek alınmadı',
      message: hasData
        ? 'Henüz yedek alınmadı — verilerini güvende tutmak için tek tıkla JSON veya şifreli (.denkva) yedek alabilirsin.'
        : null,
    };
  }

  // 14 Günlük Akıllı Yedek Koruması (en az 3 kayıt · hiç yedek yok / 14+ gün / 20+ değişiklik; Demo'da veya erteleme süresinde kapalı)
  function getSmartBackupReminder(state) {
    const empty = { shouldNotify: false, daysSinceBackup: null, changesSinceBackup: 0, recordCount: 0, message: '' };
    if (!state || typeof state !== 'object') return empty;
    if (App.Features && App.Features.DemoMode && App.Features.DemoMode.isDemoMode()) {
      return empty;
    }

    const incCount =
      (Number(state.singleIncomeTry) > 0 ? 1 : 0) +
      (state.incomeItems ? state.incomeItems.filter((i) => Number(i && i.amountTry) > 0).length : 0);
    const recordCount =
      incCount +
      (state.expenses ? state.expenses.length : 0) +
      (state.subscriptions ? state.subscriptions.length : 0) +
      (state.accounts ? state.accounts.length : 0) +
      (state.debts ? state.debts.length : 0) +
      (state.goals ? state.goals.length : 0) +
      (state.receivables ? state.receivables.length : 0) +
      (state.cardInstallments ? state.cardInstallments.length : 0) +
      (state.periodHistory ? state.periodHistory.length : 0);
    if (recordCount < 3) return empty;

    const meta = state.backupMeta || {};
    const todayIso = App.Utils.getTodayIso();
    if (
      (meta.dismissedUntil && todayIso < meta.dismissedUntil) ||
      (!meta.dismissedUntil && meta.dismissedAt === todayIso)
    ) {
      return {
        shouldNotify: false,
        daysSinceBackup: null,
        changesSinceBackup: Number(meta.changesSinceBackup) || 0,
        recordCount,
        message: '',
      };
    }

    const lastIso = meta.lastBackupAt || state.lastBackupAt || null;
    const changes = Math.max(0, Number(meta.changesSinceBackup) || 0);
    let daysSince = null;
    if (lastIso) {
      const ms = Date.parse(lastIso);
      if (Number.isFinite(ms)) {
        daysSince = Math.max(0, Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24)));
      }
    }

    const neverBackedUp = !lastIso;
    const byAge = daysSince !== null && daysSince >= 14;
    const byChanges = changes >= 20;
    if (!neverBackedUp && !byAge && !byChanges) {
      return { shouldNotify: false, daysSinceBackup: daysSince, changesSinceBackup: changes, recordCount, message: '' };
    }

    const message = neverBackedUp
      ? 'Henüz yedek almadın — verilerini bu cihazda güvende tutmak için yedek alabilirsin.'
      : byAge
      ? `Son yedeğinin üzerinden ${daysSince} gün geçti — verilerini güvenceye al.`
      : `Son yedekten beri ${changes} değişiklik yapıldı — güncel yedek önerilir.`;

    return {
      shouldNotify: true,
      daysSinceBackup: daysSince,
      changesSinceBackup: changes,
      recordCount,
      message,
    };
  }

  function getBackupReminderText(state) {
    const info = getBackupStatusInfo(state);
    return info && info.level === 'warning' ? info.message : null;
  }

  App.Backup = {
    buildBackupPayload,
    exportJson,
    exportEncryptedVault,
    exportCsv,
    importJsonFile,
    getBackupStatusInfo,
    getSmartBackupReminder,
    getBackupReminderText,
  };
})(window);
