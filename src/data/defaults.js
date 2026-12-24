/* ==========================================================================
   MaaşAkışı - Varsayılan Veriler, Renkler, İkonlar ve Kurlar
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

  const CURRENCIES = {
    TRY: {
      code: 'TRY',
      symbol: '₺',
      get label() {
        return tt('storeMsg.currencyTryLabel');
      },
    },
    USD: { code: 'USD', symbol: '$', label: 'USD ($)' },
    EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)' },
    RUB: { code: 'RUB', symbol: '₽', label: 'RUB (₽)' },
  };

  const CURRENCY_ORDER = ['TRY', 'USD', 'EUR', 'RUB'];

  const DEFAULT_RATES = {
    USD: 36.0,
    EUR: 39.0,
    RUB: 0.36,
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
    { id: 'home', get label() { return tt('storeMsg.catIcons.home'); } },
    { id: 'shopping-cart', get label() { return tt('storeMsg.catIcons.shopping-cart'); } },
    { id: 'zap', get label() { return tt('storeMsg.catIcons.zap'); } },
    { id: 'car', get label() { return tt('storeMsg.catIcons.car'); } },
    { id: 'utensils', get label() { return tt('storeMsg.catIcons.utensils'); } },
    { id: 'heart', get label() { return tt('storeMsg.catIcons.heart'); } },
    { id: 'gamepad', get label() { return tt('storeMsg.catIcons.gamepad'); } },
    { id: 'piggy-bank', get label() { return tt('storeMsg.catIcons.piggy-bank'); } },
    { id: 'shopping-bag', get label() { return tt('storeMsg.catIcons.shopping-bag'); } },
    { id: 'book', get label() { return tt('storeMsg.catIcons.book'); } },
    { id: 'phone', get label() { return tt('storeMsg.catIcons.phone'); } },
    { id: 'coffee', get label() { return tt('storeMsg.catIcons.coffee'); } },
    { id: 'plane', get label() { return tt('storeMsg.catIcons.plane'); } },
    { id: 'gift', get label() { return tt('storeMsg.catIcons.gift'); } },
    { id: 'credit-card', get label() { return tt('storeMsg.catIcons.credit-card'); } },
    { id: 'tag', get label() { return tt('storeMsg.catIcons.tag'); } },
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
      nameKey: 'profilesMeta.prof_standart.name',
      taglineKey: 'profilesMeta.prof_standart.tagline',
      get name() { return tt('profilesMeta.prof_standart.name'); },
      get tagline() { return tt('profilesMeta.prof_standart.tagline'); },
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
        { get title() { return tt('profilesMeta.prof_standart.expRent'); }, amountTry: 16000, categoryId: 'cat_kira', tagId: 'tag_zorunlu', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_standart.expMarket'); }, amountTry: 7500, categoryId: 'cat_market', tagId: 'tag_zorunlu', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_standart.expBills'); }, amountTry: 2100, categoryId: 'cat_fatura', tagId: 'tag_zorunlu', status: 'upcoming' },
        { get title() { return tt('profilesMeta.prof_standart.expTransport'); }, amountTry: 1800, categoryId: 'cat_ulasim', tagId: 'tag_zorunlu', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_standart.expDining'); }, amountTry: 3400, categoryId: 'cat_yemek', tagId: 'tag_keyfi', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_standart.expSavings'); }, amountTry: 7000, categoryId: 'cat_birikim', tagId: 'tag_planli', status: 'paid' },
      ],
      sampleSubscriptions: [
        { templateId: 'tpl_spotify', name: 'Spotify', amountTry: 59.99, renewalDay: 5, active: true, paymentStatus: 'paid', color: '#1db954', short: 'SP' },
        { templateId: 'tpl_youtube', name: 'YouTube Premium', amountTry: 79.99, renewalDay: 20, active: true, paymentStatus: 'upcoming', color: '#ff0000', short: 'YT' },
      ],
    },
    {
      id: 'prof_coklu',
      nameKey: 'profilesMeta.prof_coklu.name',
      taglineKey: 'profilesMeta.prof_coklu.tagline',
      get name() { return tt('profilesMeta.prof_coklu.name'); },
      get tagline() { return tt('profilesMeta.prof_coklu.tagline'); },
      color: '#0891b2',
      budgetModel: 'daily_limit',
      savingsTargetPct: 20,
      payday: 1,
      incomeMode: 'items',
      sampleIncomeTry: 0,
      sampleIncomeItems: [
        { get title() { return tt('profilesMeta.prof_coklu.incPrimary'); }, amountType: 'fixed', amountTry: 36000, frequency: 'monthly', dayOfMonth: 1, weekendRule: 'prev_friday', status: 'received', isPrimary: true },
        { get title() { return tt('profilesMeta.prof_coklu.incSide'); }, amountType: 'fixed', amountTry: 14000, frequency: 'monthly', dayOfMonth: 18, weekendRule: 'next_monday', status: 'expected', isPrimary: false },
      ],
      sampleBufferTry: 3500,
      recommendedModules: { projection: true, bufferJar: true, priorityOrder: true },
      sampleExpenses: [
        { get title() { return tt('profilesMeta.prof_coklu.expRent'); }, amountTry: 18500, categoryId: 'cat_kira', tagId: 'tag_zorunlu', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_coklu.expMarket'); }, amountTry: 8200, categoryId: 'cat_market', tagId: 'tag_zorunlu', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_coklu.expBills'); }, amountTry: 2900, categoryId: 'cat_fatura', tagId: 'tag_zorunlu', status: 'upcoming' },
        { get title() { return tt('profilesMeta.prof_coklu.expTransport'); }, amountTry: 2800, categoryId: 'cat_ulasim', tagId: 'tag_zorunlu', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_coklu.expDining'); }, amountTry: 2600, categoryId: 'cat_yemek', tagId: 'tag_keyfi', status: 'paid' },
      ],
      sampleSubscriptions: [
        { templateId: 'tpl_netflix', name: 'Netflix', amountTry: 149.99, renewalDay: 14, active: true, paymentStatus: 'upcoming', color: '#e50914', short: 'NF' },
        { templateId: 'tpl_prime', name: 'Amazon Prime', amountTry: 39.0, renewalDay: 10, active: true, paymentStatus: 'paid', color: '#00a8e1', short: 'AP' },
      ],
    },
    {
      id: 'prof_duzensiz',
      nameKey: 'profilesMeta.prof_duzensiz.name',
      taglineKey: 'profilesMeta.prof_duzensiz.tagline',
      get name() { return tt('profilesMeta.prof_duzensiz.name'); },
      get tagline() { return tt('profilesMeta.prof_duzensiz.tagline'); },
      color: '#10b981',
      budgetModel: 'pay_yourself_first',
      savingsTargetPct: 30,
      payday: 1,
      incomeMode: 'items',
      sampleIncomeTry: 0,
      sampleIncomeItems: [
        { get title() { return tt('profilesMeta.prof_duzensiz.incPrimary'); }, amountType: 'variable', amountTry: 32000, minAmountTry: 25000, maxAmountTry: 42000, frequency: 'monthly', dayOfMonth: 5, weekendRule: 'none', status: 'received', isPrimary: true },
        { get title() { return tt('profilesMeta.prof_duzensiz.incSide'); }, amountType: 'variable', amountTry: 12000, minAmountTry: 8000, maxAmountTry: 18000, frequency: 'biweekly', dayOfMonth: 20, weekendRule: 'prev_friday', status: 'expected', isPrimary: false },
      ],
      sampleBufferTry: 10000,
      recommendedModules: { projection: true, leakRadar: true, bufferJar: true },
      sampleExpenses: [
        { get title() { return tt('profilesMeta.prof_duzensiz.expRent'); }, amountTry: 13000, categoryId: 'cat_kira', tagId: 'tag_zorunlu', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_duzensiz.expMarket'); }, amountTry: 6500, categoryId: 'cat_market', tagId: 'tag_zorunlu', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_duzensiz.expBills'); }, amountTry: 1900, categoryId: 'cat_fatura', tagId: 'tag_zorunlu', status: 'upcoming' },
        { get title() { return tt('profilesMeta.prof_duzensiz.expDining'); }, amountTry: 2200, categoryId: 'cat_yemek', tagId: 'tag_keyfi', status: 'paid' },
        { get title() { return tt('profilesMeta.prof_duzensiz.expSavings'); }, amountTry: 6000, categoryId: 'cat_birikim', tagId: 'tag_planli', status: 'paid' },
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
      nameKey: 'themesMeta.xmas_north.name',
      tagKey: 'themesMeta.xmas_north.tag',
      descKey: 'themesMeta.xmas_north.desc',
      get name() { return tt('themesMeta.xmas_north.name'); },
      mode: 'dark',
      get tag() { return tt('themesMeta.xmas_north.tag'); },
      previewBg: 'linear-gradient(150deg, #050b16 0%, #091d30 58%, #07282b 100%)',
      previewGlow: 'radial-gradient(circle at 75% 18%, rgba(45, 212, 191, 0.42), transparent 55%)',
      previewCard: 'rgba(13, 27, 46, 0.78)',
      previewBorder: 'rgba(45, 212, 191, 0.34)',
      previewAccent: '#2dd4bf',
      previewAccent2: '#38bdf8',
      get desc() { return tt('themesMeta.xmas_north.desc'); },
    },
    {
      id: 'velvet_night',
      nameKey: 'themesMeta.velvet_night.name',
      tagKey: 'themesMeta.velvet_night.tag',
      descKey: 'themesMeta.velvet_night.desc',
      get name() { return tt('themesMeta.velvet_night.name'); },
      mode: 'dark',
      get tag() { return tt('themesMeta.velvet_night.tag'); },
      previewBg: 'linear-gradient(150deg, #080614 0%, #150e2e 55%, #1d1239 100%)',
      previewGlow: 'radial-gradient(circle at 28% 22%, rgba(192, 132, 252, 0.42), transparent 58%)',
      previewCard: 'rgba(24, 17, 44, 0.78)',
      previewBorder: 'rgba(192, 132, 252, 0.36)',
      previewAccent: '#a855f7',
      previewAccent2: '#c084fc',
      get desc() { return tt('themesMeta.velvet_night.desc'); },
    },
    {
      id: 'xmas_fireplace',
      nameKey: 'themesMeta.xmas_fireplace.name',
      tagKey: 'themesMeta.xmas_fireplace.tag',
      descKey: 'themesMeta.xmas_fireplace.desc',
      get name() { return tt('themesMeta.xmas_fireplace.name'); },
      mode: 'dark',
      get tag() { return tt('themesMeta.xmas_fireplace.tag'); },
      previewBg: 'linear-gradient(160deg, #120906 0%, #24110b 58%, #36180e 100%)',
      previewGlow: 'radial-gradient(circle at 50% 95%, rgba(245, 158, 11, 0.48), transparent 62%)',
      previewCard: 'rgba(34, 20, 15, 0.8)',
      previewBorder: 'rgba(251, 191, 36, 0.34)',
      previewAccent: '#f59e0b',
      previewAccent2: '#fb923c',
      get desc() { return tt('themesMeta.xmas_fireplace.desc'); },
    },
    {
      id: 'obsidian_gold',
      nameKey: 'themesMeta.obsidian_gold.name',
      tagKey: 'themesMeta.obsidian_gold.tag',
      descKey: 'themesMeta.obsidian_gold.desc',
      get name() { return tt('themesMeta.obsidian_gold.name'); },
      mode: 'dark',
      get tag() { return tt('themesMeta.obsidian_gold.tag'); },
      previewBg: 'linear-gradient(145deg, #060608 0%, #111114 55%, #1a1710 100%)',
      previewGlow: 'linear-gradient(125deg, transparent 22%, rgba(234, 179, 8, 0.24) 48%, transparent 72%)',
      previewCard: 'rgba(20, 20, 24, 0.84)',
      previewBorder: 'rgba(234, 179, 8, 0.42)',
      previewAccent: '#eab308',
      previewAccent2: '#fde047',
      get desc() { return tt('themesMeta.obsidian_gold.desc'); },
    },
    {
      id: 'xmas_winter',
      nameKey: 'themesMeta.xmas_winter.name',
      tagKey: 'themesMeta.xmas_winter.tag',
      descKey: 'themesMeta.xmas_winter.desc',
      get name() { return tt('themesMeta.xmas_winter.name'); },
      mode: 'light',
      get tag() { return tt('themesMeta.xmas_winter.tag'); },
      previewBg: 'linear-gradient(160deg, #dbeafe 0%, #eaf4fc 52%, #f4f9ff 100%)',
      previewGlow: 'radial-gradient(circle at 80% 20%, rgba(56, 189, 248, 0.32), transparent 55%)',
      previewCard: 'rgba(255, 255, 255, 0.82)',
      previewBorder: 'rgba(14, 116, 144, 0.22)',
      previewAccent: '#0284c7',
      previewAccent2: '#38bdf8',
      get desc() { return tt('themesMeta.xmas_winter.desc'); },
    },
    {
      id: 'light',
      nameKey: 'themesMeta.light.name',
      tagKey: 'themesMeta.light.tag',
      descKey: 'themesMeta.light.desc',
      get name() { return tt('themesMeta.light.name'); },
      mode: 'light',
      get tag() { return tt('themesMeta.light.tag'); },
      previewBg: 'linear-gradient(160deg, #f3ede2 0%, #f7f4ec 58%, #fcfaf4 100%)',
      previewGlow: 'radial-gradient(circle at 85% 15%, rgba(251, 191, 36, 0.16), transparent 52%)',
      previewCard: 'rgba(252, 250, 245, 0.92)',
      previewBorder: 'rgba(120, 113, 108, 0.2)',
      previewAccent: '#2563eb',
      previewAccent2: '#0f766e',
      get desc() { return tt('themesMeta.light.desc'); },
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
