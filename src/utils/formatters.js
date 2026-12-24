/* ==========================================================================
   MaaşAkışı - Para Birimi, Tarih, Maaş Günü ve Metin Yardımcıları
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createId(prefix) {
    return (
      (prefix || 'id') +
      '_' +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2, 7)
    );
  }

  function getActiveLocale() {
    return App.I18n && App.I18n.getIntlLocale ? App.I18n.getIntlLocale() : 'tr-TR';
  }

  // TL cinsinden tutarı aktif para birimine çevirir
  function fromTry(amountTry, currency, rates) {
    const val = Number(amountTry) || 0;
    if (currency === 'USD') {
      const r = Number(rates && rates.USD) || 36;
      return r > 0 ? val / r : val;
    }
    if (currency === 'EUR') {
      const r = Number(rates && rates.EUR) || 39;
      return r > 0 ? val / r : val;
    }
    if (currency === 'RUB') {
      const r = Number(rates && rates.RUB) || 0.36;
      return r > 0 ? val / r : val;
    }
    return val;
  }

  // Aktif para biriminde girilen tutarı temel para birimine (TL) çevirir
  function toTry(displayAmount, currency, rates) {
    const val = Number(displayAmount) || 0;
    if (currency === 'USD') {
      const r = Number(rates && rates.USD) || 36;
      return val * r;
    }
    if (currency === 'EUR') {
      const r = Number(rates && rates.EUR) || 39;
      return val * r;
    }
    if (currency === 'RUB') {
      const r = Number(rates && rates.RUB) || 0.36;
      return val * r;
    }
    return val;
  }

  const PRIVACY_KEY = 'maas_akisi_privacy_v1';

  function isPrivacyMode() {
    try {
      return global.localStorage.getItem(PRIVACY_KEY) === '1';
    } catch (e) {
      return document.documentElement.getAttribute('data-privacy') === 'on';
    }
  }

  function setPrivacyMode(enabled) {
    const on = Boolean(enabled);
    document.documentElement.setAttribute('data-privacy', on ? 'on' : 'off');
    try {
      global.localStorage.setItem(PRIVACY_KEY, on ? '1' : '0');
    } catch (e) {
      // Depolama kısıtlıysa sadece DOM üzerinde tut
    }
    return on;
  }

  function formatMoney(amountTry, state, opts) {
    if (!(opts && opts.unmasked) && isPrivacyMode()) {
      return '••••';
    }
    const currency = state.currency || 'TRY';
    const converted = fromTry(amountTry, currency, state.rates);
    const meta = App.Defaults.CURRENCIES[currency] || App.Defaults.CURRENCIES.TRY;
    const formatted = new Intl.NumberFormat(getActiveLocale(), {
      minimumFractionDigits: 0,
      maximumFractionDigits: currency === 'TRY' || currency === 'RUB' ? 0 : 2,
    }).format(converted);

    if (currency === 'TRY' || currency === 'RUB') {
      return formatted + ' ' + meta.symbol;
    }
    return meta.symbol + formatted;
  }

  function formatInputNumber(amountTry, state) {
    const converted = fromTry(amountTry, state.currency || 'TRY', state.rates);
    if (!converted) return '';
    return state.currency === 'TRY'
      ? String(Math.round(converted * 100) / 100)
      : String(Math.round(converted * 100) / 100);
  }

  // Kavanoz varlık türü (TRY / USD / EUR / RUB / GOLD) için 1 birimin TL karşılığı
  function getAssetUnitTry(assetType, rates) {
    const r = rates || App.Defaults.DEFAULT_RATES;
    if (assetType === 'USD') return Number(r.USD) > 0 ? Number(r.USD) : 36;
    if (assetType === 'EUR') return Number(r.EUR) > 0 ? Number(r.EUR) : 39;
    if (assetType === 'RUB') return Number(r.RUB) > 0 ? Number(r.RUB) : 0.36;
    if (assetType === 'GOLD') return Number(r.GOLD) > 0 ? Number(r.GOLD) : 3350;
    return 1;
  }

  function formatAssetAmount(assetType, amount, opts) {
    if (!(opts && opts.unmasked) && isPrivacyMode()) {
      return '•••';
    }
    const n = Number(amount) || 0;
    const fmt = n.toLocaleString(getActiveLocale(), { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    if (assetType === 'USD') return '$' + fmt;
    if (assetType === 'EUR') return '€' + fmt;
    if (assetType === 'RUB') return fmt + ' ₽';
    if (assetType === 'GOLD') {
      const unit = App.I18n ? App.I18n.t('common.goldUnit', null, 'gr Altın') : 'gr Altın';
      return fmt + ' ' + unit;
    }
    return fmt + ' ₺';
  }

  function getTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function formatDateTr(isoDate) {
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return new Intl.DateTimeFormat(getActiveLocale(), {
      day: 'numeric',
      month: 'short',
    }).format(d);
  }

  // Seçilen maaş gününe (1-31) kaç gün kaldığını hesaplar (kısa ayları da güvenle işler)
  function getPaydayCountdown(payday) {
    const safeDay = Math.min(31, Math.max(1, Number(payday) || 15));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    function clampDate(year, month, targetDay) {
      const lastDay = new Date(year, month + 1, 0).getDate();
      return new Date(year, month, Math.min(targetDay, lastDay));
    }

    let nextPayday = clampDate(today.getFullYear(), today.getMonth(), safeDay);
    if (nextPayday.getTime() < today.getTime()) {
      nextPayday = clampDate(today.getFullYear(), today.getMonth() + 1, safeDay);
    }

    const diffMs = nextPayday.getTime() - today.getTime();
    const daysLeft = Math.round(diffMs / (1000 * 60 * 60 * 24));

    const dateLabel = new Intl.DateTimeFormat(getActiveLocale(), {
      day: 'numeric',
      month: 'long',
    }).format(nextPayday);

    // Önceki maaş gününü bulup dönem ilerleme yüzdesini hesapla
    let prevPayday;
    if (nextPayday.getMonth() === today.getMonth() && nextPayday.getFullYear() === today.getFullYear()) {
      prevPayday = clampDate(today.getFullYear(), today.getMonth() - 1, safeDay);
    } else {
      prevPayday = clampDate(today.getFullYear(), today.getMonth(), safeDay);
    }
    if (prevPayday.getTime() > today.getTime()) {
      prevPayday = clampDate(prevPayday.getFullYear(), prevPayday.getMonth() - 1, safeDay);
    }

    const totalCycleDays = Math.max(
      1,
      Math.round((nextPayday.getTime() - prevPayday.getTime()) / (1000 * 60 * 60 * 24))
    );
    const daysPassed = Math.max(
      0,
      Math.min(
        totalCycleDays,
        Math.round((today.getTime() - prevPayday.getTime()) / (1000 * 60 * 60 * 24))
      )
    );
    const cycleProgressPct =
      daysLeft === 0 ? 0 : Math.min(100, Math.round((daysPassed / totalCycleDays) * 100));

    return { daysLeft, dateLabel, daysPassed, totalCycleDays, cycleProgressPct };
  }

  App.Utils = {
    escapeHtml,
    createId,
    fromTry,
    toTry,
    formatMoney,
    formatInputNumber,
    isPrivacyMode,
    setPrivacyMode,
    getAssetUnitTry,
    formatAssetAmount,
    getTodayIso,
    formatDateTr,
    getPaydayCountdown,
  };
})(window);
