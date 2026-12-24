/* ==========================================================================
   Denkva v2 — Merkezi Çoklu Dil Motoru (TR · EN · RU)
   - locales/{tr,en,ru}.json yükler (çevrimdışı/file:// için dahili yedekli)
   - Mevcut localStorage kullanıcıları varsayılan 'tr' kalır; ilk ziyarette
     navigator.language algılanır (ru* -> ru, en* -> en, diğer -> tr).
   - Türkçe sayı ek uyumu (trNumberSuffix) ve Intl yerel biçimlendirme sağlar.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const LANG_KEY = 'maas_akisi_lang_v1';
  const DATA_KEY = 'maas_akisi_v1';
  const SUPPORTED = ['tr', 'en', 'ru'];
  const INTL_LOCALE = { tr: 'tr-TR', en: 'en-US', ru: 'ru-RU' };

  const bundled = App.I18nBundles || {};
  const dicts = {
    tr: bundled.tr || null,
    en: bundled.en || null,
    ru: bundled.ru || null,
  };
  const listeners = new Set();
  let currentLang = 'tr';

  // Varsayılan Türkçe kategori ve etiket eşleştirme haritası (eski kullanıcı verisini bozmadan çevirir)
  const DEFAULT_CAT_TR_NAMES = {
    cat_kira: 'Kira / Ev',
    cat_market: 'Market & Gıda',
    cat_fatura: 'Faturalar',
    cat_ulasim: 'Ulaşım',
    cat_yemek: 'Yeme & İçme',
    cat_saglik: 'Sağlık',
    cat_eglence: 'Eğlence & Hobi',
    cat_birikim: 'Birikim',
    cat_diger: 'Diğer',
    cat_alisveris: 'Alışveriş',
    cat_abonelik: 'Abonelikler',
  };

  const DEFAULT_TAG_TR_NAMES = {
    tag_zorunlu: 'Zorunlu',
    tag_keyfi: 'Keyfi',
    tag_planli: 'Planlı',
    tag_acil: 'Acil',
  };

  function detectInitialLang() {
    try {
      const saved = global.localStorage.getItem(LANG_KEY);
      if (saved && SUPPORTED.includes(saved)) return saved;
      // Mevcut Türkçe kullanıcı verisi varsa varsayılan 'tr' korunsun
      if (global.localStorage.getItem(DATA_KEY)) return 'tr';
    } catch (e) {
      // ignore
    }
    const nav = (global.navigator && (global.navigator.language || global.navigator.userLanguage)) || '';
    const low = String(nav).toLowerCase();
    if (low.startsWith('ru')) return 'ru';
    if (low.startsWith('en')) return 'en';
    return 'tr';
  }

  async function loadDict(lang) {
    const safe = SUPPORTED.includes(lang) ? lang : 'tr';
    if (dicts[safe]) return dicts[safe];
    if (typeof fetch === 'function' && global.location && global.location.protocol !== 'file:') {
      try {
        const res = await fetch(`./locales/${safe}.json`, { cache: 'no-cache' });
        if (res && res.ok) {
          dicts[safe] = await res.json();
          return dicts[safe];
        }
      } catch (e) {
        // Çevrimdışında SW önbelleğinden veya yedekten devam
      }
    }
    dicts[safe] = dicts[safe] || {};
    return dicts[safe];
  }

  function lookup(dict, key) {
    if (!dict || !key) return undefined;
    const parts = String(key).split('.');
    let cur = dict;
    for (let i = 0; i < parts.length; i++) {
      if (cur && typeof cur === 'object' && parts[i] in cur) {
        cur = cur[parts[i]];
      } else {
        return undefined;
      }
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  function interpolate(str, params) {
    if (!params || typeof params !== 'object') return str;
    return String(str).replace(/\{(\w+)\}/g, (_, k) =>
      params[k] != null ? String(params[k]) : `{${k}}`
    );
  }

  function t(key, params, fallbackText) {
    const val =
      lookup(dicts[currentLang], key) ??
      lookup(dicts.tr, key) ??
      lookup(dicts.en, key) ??
      (fallbackText != null ? fallbackText : key);
    return interpolate(val, params);
  }

  // Türkçe sayı ünlü uyumu (örn. %29'u, %68'i, %50'si, %30'u, %100'ü, %20'sinde)
  function trNumberSuffix(num, form) {
    const n = Math.abs(Math.round(Number(num) || 0));
    const kind = form || 'acc'; // 'acc' (-i/-ı/-u/-ü/-si) | 'loc' (-inde/-ında/-unda/-ünde) | 'dat' (-ine/-ına/-una/-üne)
    const last1 = n % 10;
    const last2 = n % 100;

    // 1..9 birler basamağı; 0 ise onlar/yüzler basamağına bak
    let vowel = 'i';
    let endsWithVowel = false;

    if (last1 !== 0) {
      if (last1 === 1 || last1 === 5 || last1 === 8) {
        vowel = 'i';
      } else if (last1 === 2 || last1 === 7) {
        vowel = 'i';
        endsWithVowel = true;
      } else if (last1 === 3 || last1 === 4) {
        vowel = 'ü';
      } else if (last1 === 6) {
        vowel = 'ı';
        endsWithVowel = true;
      } else if (last1 === 9) {
        vowel = 'u';
      }
    } else if (n === 0) {
      vowel = 'ı'; // sıfır -> sıfırı
    } else if (last2 !== 0) {
      if (last2 === 10 || last2 === 30) {
        vowel = 'u';
      } else if (last2 === 20 || last2 === 50) {
        vowel = 'i';
        endsWithVowel = true;
      } else if (last2 === 40 || last2 === 60 || last2 === 90) {
        vowel = 'ı';
      } else if (last2 === 70 || last2 === 80) {
        vowel = 'i';
      }
    } else {
      // 100, 200, ... -> yüz
      vowel = 'ü';
    }

    if (kind === 'loc') {
      const buf = endsWithVowel ? 's' : '';
      const de = vowel === 'ı' || vowel === 'u' ? 'da' : 'de';
      return "'" + buf + vowel + 'n' + de;
    }
    if (kind === 'dat') {
      const buf = endsWithVowel ? 's' : '';
      const e = vowel === 'ı' || vowel === 'u' ? 'a' : 'e';
      return "'" + buf + vowel + 'n' + e;
    }
    // acc / iyelik (-i, -ı, -u, -ü, -si, -sı)
    const buf = endsWithVowel ? 's' : '';
    return "'" + buf + vowel;
  }

  function applyDomTranslations() {
    document.documentElement.lang = currentLang;
    document.title = t('meta.title', null, 'Denkva');

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key, null, el.textContent);
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.getAttribute('data-i18n-html');
      if (key) el.innerHTML = t(key, null, el.innerHTML);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key, null, el.getAttribute('placeholder') || ''));
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) {
        const val = t(key, null, el.getAttribute('title') || '');
        el.setAttribute('title', val);
        if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', val);
      }
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria');
      if (key) el.setAttribute('aria-label', t(key, null, el.getAttribute('aria-label') || ''));
    });

    // Dil seçici aktif durumunu güncelle
    document.querySelectorAll('[data-lang-choice]').forEach((btn) => {
      const isAct = btn.getAttribute('data-lang-choice') === currentLang;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });
  }

  function translateCategoryName(cat) {
    if (!cat) return '';
    if (typeof cat === 'string') return cat;
    const defTr = DEFAULT_CAT_TR_NAMES[cat.id];
    if (defTr && cat.name === defTr && currentLang !== 'tr') {
      return t('categories.defaults.' + cat.id, null, cat.name);
    }
    return cat.name;
  }

  function translateTagName(tag) {
    if (!tag) return '';
    if (typeof tag === 'string') return tag;
    const defTr = DEFAULT_TAG_TR_NAMES[tag.id];
    if (defTr && tag.name === defTr && currentLang !== 'tr') {
      return t('categories.tags.' + tag.id, null, tag.name);
    }
    return tag.name;
  }

  function translateSubCategory(catKey) {
    if (!catKey) return '';
    return t('subs.cats.' + catKey, null, catKey);
  }

  async function init() {
    currentLang = detectInitialLang();
    await Promise.all([loadDict('tr'), loadDict(currentLang)]);
    applyDomTranslations();
    return currentLang;
  }

  async function setLang(lang) {
    const next = SUPPORTED.includes(lang) ? lang : 'tr';
    await loadDict(next);
    currentLang = next;
    try {
      global.localStorage.setItem(LANG_KEY, next);
    } catch (e) {
      // ignore
    }
    applyDomTranslations();
    const toastEl = document.getElementById('app-toast');
    if (toastEl) {
      toastEl.classList.remove('show', 'visible');
      toastEl.innerHTML = '';
    }
    listeners.forEach((fn) => {
      try {
        fn(currentLang);
      } catch (e) {
        // ignore
      }
    });
    return currentLang;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  App.I18n = {
    SUPPORTED,
    init,
    setLang,
    getLang: () => currentLang,
    getIntlLocale: () => INTL_LOCALE[currentLang] || 'tr-TR',
    t,
    trNumberSuffix,
    applyDomTranslations,
    translateCategoryName,
    translateTagName,
    translateSubCategory,
    subscribe,
  };
})(window);
