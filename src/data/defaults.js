/* ==========================================================================
   MaaşAkışı - Varsayılan Veriler, Renkler, İkonlar ve Kurlar
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const CURRENCIES = {
    TRY: { code: 'TRY', symbol: '₺', label: 'TL (₺)' },
    USD: { code: 'USD', symbol: '$', label: 'USD ($)' },
    EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  };

  const CURRENCY_ORDER = ['TRY', 'USD', 'EUR'];

  const DEFAULT_RATES = {
    USD: 36.0,
    EUR: 39.0,
    GOLD: 3350.0,
  };

  const CATEGORY_COLORS = [
    '#4f46e5', // İndigo
    '#10b981', // Zümrüt
    '#f59e0b', // Kehribar
    '#0ea5e9', // Gökyüzü
    '#f97316', // Turuncu
    '#ec4899', // Pembe
    '#8b5cf6', // Mor
    '#14b8a6', // Turkuaz
    '#ef4444', // Kırmızı
    '#84cc16', // Limon
    '#06b6d4', // Camgöbeği
    '#64748b', // Arduvaz
  ];

  const CATEGORY_ICONS = [
    { id: 'home', label: 'Ev / Kira' },
    { id: 'shopping-cart', label: 'Market' },
    { id: 'zap', label: 'Fatura' },
    { id: 'car', label: 'Ulaşım' },
    { id: 'utensils', label: 'Yemek' },
    { id: 'heart', label: 'Sağlık' },
    { id: 'gamepad', label: 'Eğlence' },
    { id: 'piggy-bank', label: 'Birikim' },
    { id: 'shopping-bag', label: 'Alışveriş' },
    { id: 'book', label: 'Eğitim' },
    { id: 'phone', label: 'İletişim' },
    { id: 'coffee', label: 'Kafe' },
    { id: 'plane', label: 'Seyahat' },
    { id: 'gift', label: 'Hediye' },
    { id: 'credit-card', label: 'Kart / Borç' },
    { id: 'tag', label: 'Diğer' },
  ];

  const DEFAULT_CATEGORIES = [
    { id: 'cat_kira', name: 'Kira / Ev', color: '#4f46e5', icon: 'home' },
    { id: 'cat_market', name: 'Market & Gıda', color: '#10b981', icon: 'shopping-cart' },
    { id: 'cat_fatura', name: 'Faturalar', color: '#f59e0b', icon: 'zap' },
    { id: 'cat_ulasim', name: 'Ulaşım', color: '#0ea5e9', icon: 'car' },
    { id: 'cat_yemek', name: 'Yeme & İçme', color: '#f97316', icon: 'utensils' },
    { id: 'cat_saglik', name: 'Sağlık', color: '#ec4899', icon: 'heart' },
    { id: 'cat_eglence', name: 'Eğlence & Hobi', color: '#8b5cf6', icon: 'gamepad' },
    { id: 'cat_birikim', name: 'Birikim', color: '#14b8a6', icon: 'piggy-bank' },
    { id: 'cat_diger', name: 'Diğer', color: '#64748b', icon: 'tag' },
  ];

  const POPULAR_SUBSCRIPTIONS = [
    { id: 'tpl_spotify', name: 'Spotify', defaultPriceTry: 59.99, color: '#1db954', short: 'SP' },
    { id: 'tpl_youtube', name: 'YouTube Premium', defaultPriceTry: 79.99, color: '#ff0000', short: 'YT' },
    { id: 'tpl_netflix', name: 'Netflix', defaultPriceTry: 149.99, color: '#e50914', short: 'NF' },
    { id: 'tpl_prime', name: 'Amazon Prime', defaultPriceTry: 39.0, color: '#00a8e1', short: 'AP' },
    { id: 'tpl_google_one', name: 'Google One', defaultPriceTry: 49.99, color: '#4285f4', short: 'G1' },
    { id: 'tpl_icloud', name: 'iCloud+', defaultPriceTry: 39.99, color: '#0ea5e9', short: 'iC' },
    { id: 'tpl_disney', name: 'Disney+', defaultPriceTry: 164.9, color: '#113ccf', short: 'D+' },
    { id: 'tpl_apple_music', name: 'Apple Music', defaultPriceTry: 39.99, color: '#fa243c', short: 'AM' },
    { id: 'tpl_blutv', name: 'BluTV / Max', defaultPriceTry: 199.9, color: '#2563eb', short: 'MX' },
    { id: 'tpl_chatgpt', name: 'ChatGPT Plus', defaultPriceTry: 720.0, color: '#10a37f', short: 'AI' },
  ];

  // 50/30/20 için varsayılan kategori gruplaması (ihtiyaç vs birikim; geri kalanı istek)
  const NEED_CATEGORY_IDS = ['cat_kira', 'cat_market', 'cat_fatura', 'cat_ulasim', 'cat_saglik'];
  const SAVING_CATEGORY_IDS = ['cat_birikim'];

  const DEFAULT_TAGS = [
    { id: 'tag_zorunlu', name: 'Zorunlu', color: '#4f46e5' },
    { id: 'tag_keyfi', name: 'Keyfi', color: '#f59e0b' },
    { id: 'tag_planli', name: 'Planlı', color: '#10b981' },
    { id: 'tag_acil', name: 'Acil', color: '#ef4444' },
  ];

  const LIFE_PROFILES = [
    {
      id: 'prof_standart',
      name: 'Standart Aylık Maaş',
      tagline: 'Tek düzenli aylık maaş, temel giderler ve 50/30/20 dengesi',
      color: '#3b82f6',
      budgetModel: '50_30_20',
      savingsTargetPct: 20,
      payday: 15,
      incomeMode: 'single',
      sampleIncomeTry: 48000,
      sampleIncomeItems: [],
      sampleBufferTry: 0,
      recommendedModules: { projection: true, bufferJar: true },
      sampleExpenses: [
        { title: 'Ev Kirası', amountTry: 16000, categoryId: 'cat_kira', tagId: 'tag_zorunlu', status: 'paid' },
        { title: 'Aylık Market', amountTry: 7500, categoryId: 'cat_market', tagId: 'tag_zorunlu', status: 'paid' },
        { title: 'Elektrik & İnternet', amountTry: 2100, categoryId: 'cat_fatura', tagId: 'tag_zorunlu', status: 'upcoming' },
        { title: 'Ulaşım', amountTry: 1800, categoryId: 'cat_ulasim', tagId: 'tag_zorunlu', status: 'paid' },
        { title: 'Yeme & Kahve', amountTry: 3400, categoryId: 'cat_yemek', tagId: 'tag_keyfi', status: 'paid' },
        { title: 'Aylık Birikim', amountTry: 7000, categoryId: 'cat_birikim', tagId: 'tag_planli', status: 'paid' },
      ],
      sampleSubscriptions: [
        { templateId: 'tpl_spotify', name: 'Spotify', amountTry: 59.99, renewalDay: 5, active: true, paymentStatus: 'paid', color: '#1db954', short: 'SP' },
        { templateId: 'tpl_youtube', name: 'YouTube Premium', amountTry: 79.99, renewalDay: 20, active: true, paymentStatus: 'upcoming', color: '#ff0000', short: 'YT' },
      ],
    },
    {
      id: 'prof_coklu',
      name: 'Farklı Tarihli Çoklu Gelir',
      tagline: 'Ayın 1\'i maaş + 18\'i ek gelir, Alındı/Bekleniyor ve nakit takvimi',
      color: '#0891b2',
      budgetModel: 'daily_limit',
      savingsTargetPct: 20,
      payday: 1,
      incomeMode: 'items',
      sampleIncomeTry: 0,
      sampleIncomeItems: [
        { title: 'Ana Maaş', amountType: 'fixed', amountTry: 36000, frequency: 'monthly', dayOfMonth: 1, weekendRule: 'prev_friday', status: 'received', isPrimary: true },
        { title: 'Ek Proje / Kira', amountType: 'fixed', amountTry: 14000, frequency: 'monthly', dayOfMonth: 18, weekendRule: 'next_monday', status: 'expected', isPrimary: false },
      ],
      sampleBufferTry: 3500,
      recommendedModules: { projection: true, bufferJar: true, priorityOrder: true },
      sampleExpenses: [
        { title: 'Kira & Aidat', amountTry: 18500, categoryId: 'cat_kira', tagId: 'tag_zorunlu', status: 'paid' },
        { title: 'Mutfak & Market', amountTry: 8200, categoryId: 'cat_market', tagId: 'tag_zorunlu', status: 'paid' },
        { title: 'Faturalar', amountTry: 2900, categoryId: 'cat_fatura', tagId: 'tag_zorunlu', status: 'upcoming' },
        { title: 'Ulaşım / Yakıt', amountTry: 2800, categoryId: 'cat_ulasim', tagId: 'tag_zorunlu', status: 'paid' },
        { title: 'Hafta Sonu Yemek', amountTry: 2600, categoryId: 'cat_yemek', tagId: 'tag_keyfi', status: 'paid' },
      ],
      sampleSubscriptions: [
        { templateId: 'tpl_netflix', name: 'Netflix', amountTry: 149.99, renewalDay: 14, active: true, paymentStatus: 'upcoming', color: '#e50914', short: 'NF' },
        { templateId: 'tpl_prime', name: 'Amazon Prime', amountTry: 39.0, renewalDay: 10, active: true, paymentStatus: 'paid', color: '#00a8e1', short: 'AP' },
      ],
    },
    {
      id: 'prof_duzensiz',
      name: 'Düzensiz / Dönemsel Kazanç',
      tagline: 'Değişken (min–max) freelance gelir, güçlü Tampon Kavanozu ve birikim',
      color: '#10b981',
      budgetModel: 'pay_yourself_first',
      savingsTargetPct: 30,
      payday: 1,
      incomeMode: 'items',
      sampleIncomeTry: 0,
      sampleIncomeItems: [
        { title: 'Freelance / Proje 1', amountType: 'variable', amountTry: 32000, minAmountTry: 25000, maxAmountTry: 42000, frequency: 'monthly', dayOfMonth: 5, weekendRule: 'none', status: 'received', isPrimary: true },
        { title: 'Dönemsel Danışmanlık', amountType: 'variable', amountTry: 12000, minAmountTry: 8000, maxAmountTry: 18000, frequency: 'biweekly', dayOfMonth: 20, weekendRule: 'prev_friday', status: 'expected', isPrimary: false },
      ],
      sampleBufferTry: 10000,
      recommendedModules: { projection: true, leakRadar: true, bufferJar: true },
      sampleExpenses: [
        { title: 'Kira Payı', amountTry: 13000, categoryId: 'cat_kira', tagId: 'tag_zorunlu', status: 'paid' },
        { title: 'Market', amountTry: 6500, categoryId: 'cat_market', tagId: 'tag_zorunlu', status: 'paid' },
        { title: 'İnternet & Faturalar', amountTry: 1900, categoryId: 'cat_fatura', tagId: 'tag_zorunlu', status: 'upcoming' },
        { title: 'Kafe & Çalışma Alanı', amountTry: 2200, categoryId: 'cat_yemek', tagId: 'tag_keyfi', status: 'paid' },
        { title: 'Yatırım / Birikim', amountTry: 6000, categoryId: 'cat_birikim', tagId: 'tag_planli', status: 'paid' },
      ],
      sampleSubscriptions: [
        { templateId: 'tpl_chatgpt', name: 'ChatGPT Plus', amountTry: 720.0, renewalDay: 12, active: true, paymentStatus: 'paid', color: '#10a37f', short: 'AI' },
        { templateId: 'tpl_spotify', name: 'Spotify', amountTry: 59.99, renewalDay: 22, active: true, paymentStatus: 'upcoming', color: '#1db954', short: 'SP' },
      ],
    },
  ];

  const LEGACY_THEME_MAP = {
    dark: 'velvet_night',
    ocean: 'xmas_north',
    sage: 'light',
    sunset: 'light',
    dotted: 'light',
  };

  // 6 İmza Tema — Eski kullanıcı ID'leri (xmas_north, xmas_fireplace, xmas_winter, light) korunur
  const THEMES = [
    {
      id: 'xmas_north',
      name: 'Kuzey Masalı',
      mode: 'dark',
      tag: 'Yenilenmiş',
      previewBg: 'linear-gradient(150deg, #050b16 0%, #091d30 58%, #07282b 100%)',
      previewGlow: 'radial-gradient(circle at 75% 18%, rgba(45, 212, 191, 0.42), transparent 55%)',
      previewCard: 'rgba(13, 27, 46, 0.78)',
      previewBorder: 'rgba(45, 212, 191, 0.34)',
      previewAccent: '#2dd4bf',
      previewAccent2: '#38bdf8',
      desc: 'Derin gece laciverdinde zümrüt–camgöbeği aurora ışıkları ve silik yıldızlar.',
    },
    {
      id: 'velvet_night',
      name: 'Gece Kadifesi',
      mode: 'dark',
      tag: 'Yeni',
      previewBg: 'linear-gradient(150deg, #080614 0%, #150e2e 55%, #1d1239 100%)',
      previewGlow: 'radial-gradient(circle at 28% 22%, rgba(192, 132, 252, 0.42), transparent 58%)',
      previewCard: 'rgba(24, 17, 44, 0.78)',
      previewBorder: 'rgba(192, 132, 252, 0.36)',
      previewAccent: '#a855f7',
      previewAccent2: '#c084fc',
      desc: 'Obsidyen gecede süzülen mor–lila ışık sisleri ve ince mimari çizgiler.',
    },
    {
      id: 'xmas_fireplace',
      name: 'Sıcak Şömine',
      mode: 'dark',
      tag: 'Yenilenmiş',
      previewBg: 'linear-gradient(160deg, #120906 0%, #24110b 58%, #36180e 100%)',
      previewGlow: 'radial-gradient(circle at 50% 95%, rgba(245, 158, 11, 0.48), transparent 62%)',
      previewCard: 'rgba(34, 20, 15, 0.8)',
      previewBorder: 'rgba(251, 191, 36, 0.34)',
      previewAccent: '#f59e0b',
      previewAccent2: '#fb923c',
      desc: 'Alttan nefes alan bakır–kehribar parıltısı ve süzülen ince altın kıvılcımlar.',
    },
    {
      id: 'obsidian_gold',
      name: 'Obsidyen Altın',
      mode: 'dark',
      tag: 'Yeni',
      previewBg: 'linear-gradient(145deg, #060608 0%, #111114 55%, #1a1710 100%)',
      previewGlow: 'linear-gradient(125deg, transparent 22%, rgba(234, 179, 8, 0.24) 48%, transparent 72%)',
      previewCard: 'rgba(20, 20, 24, 0.84)',
      previewBorder: 'rgba(234, 179, 8, 0.42)',
      previewAccent: '#eab308',
      previewAccent2: '#fde047',
      desc: 'Mat kömür siyahında yavaşça kayan metalik altın yansıması ve keskin çizgiler.',
    },
    {
      id: 'xmas_winter',
      name: 'Kış Masalı',
      mode: 'light',
      tag: 'Yenilenmiş',
      previewBg: 'linear-gradient(160deg, #dbeafe 0%, #eaf4fc 52%, #f4f9ff 100%)',
      previewGlow: 'radial-gradient(circle at 80% 20%, rgba(56, 189, 248, 0.32), transparent 55%)',
      previewCard: 'rgba(255, 255, 255, 0.82)',
      previewBorder: 'rgba(14, 116, 144, 0.22)',
      previewAccent: '#0284c7',
      previewAccent2: '#38bdf8',
      desc: 'Buzlu cam serinliğinde gümüş–buz mavisi ışıklar ve yumuşak kar bokehleri.',
    },
    {
      id: 'light',
      name: 'Sade Kağıt',
      mode: 'light',
      tag: 'Sade Açık v2',
      previewBg: 'linear-gradient(160deg, #f3ede2 0%, #f7f4ec 58%, #fcfaf4 100%)',
      previewGlow: 'radial-gradient(circle at 85% 15%, rgba(251, 191, 36, 0.16), transparent 52%)',
      previewCard: 'rgba(252, 250, 245, 0.92)',
      previewBorder: 'rgba(120, 113, 108, 0.2)',
      previewAccent: '#2563eb',
      previewAccent2: '#0f766e',
      desc: 'Güneş vurmuş sıcak porselen tonu, mikro kağıt dokusu ve sıfır hareket.',
    },
  ];

  function resolveThemeId(themeId) {
    const raw = typeof themeId === 'string' ? themeId.trim() : '';
    if (THEMES.some((t) => t.id === raw)) return raw;
    if (raw && LEGACY_THEME_MAP[raw]) return LEGACY_THEME_MAP[raw];
    return 'light';
  }

  function createInitialState() {
    return {
      schemaVersion: 2,
      version: 2,
      theme: 'light', // geriye uyumluluk ('light' | 'dark')
      themeId: 'light', // 6 imza temadan biri
      reduceMotion: false, // geriye uyumluluk
      fxIntensity: 'calm', // 'vivid' (Canlı) | 'calm' (Sakin) | 'static' (Kapalı/Statik)
      glassDepth: 'balanced', // 'matte' (Mat) | 'balanced' (Dengeli) | 'crystal' (Kristal)
      budgetPulseLight: false, // Bütçe temposuna göre ince kenar/tepe ortam ışığı
      currency: 'TRY', // 'TRY' | 'USD' | 'EUR'
      rates: { ...DEFAULT_RATES }, // 1 USD, 1 EUR ve 1 gr Altın kaç TL
      ratesMeta: {
        autoUpdate: true,
        lastUpdatedAt: null,
        source: 'live', // 'live' | 'manual'
      },
      payday: 15, // 1 - 31
      vizMode: 'sankey', // 'sankey' | 'donut' | 'jars'
      budgetModel: '50_30_20', // '50_30_20' | 'pay_yourself_first' | 'zero_based' | 'daily_limit'
      savingsTargetPct: 20, // Önce Kendine Öde hedef yüzdesi (5-50)
      incomeMode: 'single', // 'single' | 'items'
      singleIncomeTry: 0,
      singleIncomeStatus: 'received', // 'received' | 'expected'
      singleWeekendRule: 'none', // 'none' | 'prev_friday' | 'next_monday'
      singleFrequency: 'monthly',
      incomeItems: [
        {
          id: 'inc_ana',
          title: 'Maaş',
          amountType: 'fixed',
          amountTry: 0,
          minAmountTry: 0,
          maxAmountTry: 0,
          frequency: 'monthly',
          dayOfMonth: 15,
          anchorDate: '',
          weekendRule: 'none',
          status: 'received',
          isPrimary: true,
          accountId: '',
        },
      ],
      categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
      categoryLimits: {}, // { [categoryId]: limitTry } — Faz 11 Dijital Zarf (isteğe bağlı aylık limitler)
      tags: DEFAULT_TAGS.map((t) => ({ ...t })),
      expenses: [], // { id, title, amountTry, categoryId, date, note, tagId, status: 'paid'|'upcoming', priority: 'critical'|'flexible', accountId }
      subscriptions: [], // { id, name, amountTry, previousAmountTry, lastAmountChangeAt, renewalDay, active, color, short, paymentStatus: 'paid'|'upcoming', priority: 'critical'|'flexible' }
      installments: [], // { id, title, monthlyAmountTry, type: 'installment'|'fixed', totalMonths, remainingMonths, dueDay, active, paymentStatus: 'paid'|'upcoming', priority: 'critical'|'flexible' }
      buffer: {
        balanceTry: 0,
        periodNetTry: 0, // Bu dönemde tampona aktarılan (+) veya tampondan çekilen (-)
        assetType: 'TRY', // 'TRY' | 'USD' | 'EUR' | 'GOLD'
        assetAmount: 0, // TRY dışındaki varlık türünde birim miktar (örn. 4.5 gr Altın)
        history: [], // { id, type: 'deposit'|'withdraw', amountTry, note, date }
      },
      goals: [], // { id, title, targetTry, savedTry, assetType, assetAmount, targetDate, icon, createdAt }
      debts: [], // { id, title, debtType: 'credit_card'|'loan'|'personal', remainingTry, monthlyPlannedTry, monthlyInterestPct, dueDay, createdAt }
      accounts: [], // { id, type: 'bank'|'cash'|'investment'|'credit_card', name, balanceTry, assetType, assetAmount, limitTry, statementDay, dueDay, debtTry, createdAt }
      cardInstallments: [], // { id, accountId, title, categoryId, tagId, note, priority, totalAmountTry, installmentCount, currentInstallment, remainingInstallments, monthlyAmountTry, startPeriod, currentExpenseId, createdAt }
      cardPaymentsPeriodTry: 0, // Bu dönem bankadan/nakitten yapılan kredi kartı ekstre ödemeleri toplamı
      receivables: [], // { id, title, amountTry, expectedDate, status: 'open'|'collected', collectedAt, collectedAccountId, createdAt }
      netWorthIncludeJars: true, // Kavanozları (Tampon+Hedef) net servete ayrıca ekle (çift sayım koruması anahtarı)
      lifeEvents: [], // { id, title, monthKey: 'YYYY-MM', mode: 'once_amount'|'recurring_amount'|'income_pct', value, createdAt }
      periodHistory: [], // Kapatılan dönemlerin karneleri (+ netWorthTry)
      lastBackupAt: null, // Son yedekleme tarihi (ISO)
      restoredFromBackupAt: null, // JSON yedeğinden geri yükleme zamanı (ISO)
      dirtySinceBackup: false, // Son yedek/geri yüklemeden beri veri değişti mi
      backupMeta: {
        lastBackupAt: null,
        changesSinceBackup: 0,
        dismissedAt: null,
      },
      focusView: 'overview', // 'overview' | 'today' | 'plan' | 'assets'
      aiConfig: {
        provider: 'gemini', // 'gemini' | 'openai' | 'custom'
        apiKey: '',
        model: 'gemini-2.5-flash',
        customEndpoint: '',
      },
      leakThresholdTry: 250, // Sızıntı Radarı varsayılan küçük harcama eşiği (TL)
      workHours: {
        enabled: false, // Emek Saati Modu (varsayılan kapalı)
        monthlyHours: 180,
      },
      modules: {
        simulator: false,
        installments: false,
        quickPaste: false,
        projection: false,
        abCompare: false,
        leakRadar: false,
        bufferJar: true,
        priorityOrder: false,
        aiAssistant: false,
      },
    };
  }

  App.Defaults = {
    CURRENCIES,
    CURRENCY_ORDER,
    DEFAULT_RATES,
    CATEGORY_COLORS,
    CATEGORY_ICONS,
    DEFAULT_CATEGORIES,
    DEFAULT_TAGS,
    THEMES,
    LEGACY_THEME_MAP,
    resolveThemeId,
    LIFE_PROFILES,
    POPULAR_SUBSCRIPTIONS,
    NEED_CATEGORY_IDS,
    SAVING_CATEGORY_IDS,
    createInitialState,
  };
})(window);
