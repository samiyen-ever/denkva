# Denkva v2 — Proje Hafıza Dosyası (`PROJECT_CONTEXT.md`)

> Sunucusuz, çevrimdışı çalışabilen, cihaz içi kişisel bütçe, nakit akışı ve varlık uygulaması için teknik referans. (Eski marka adı: MaaşAkışı; sıfır veri kaybı için dahili `window.MaasAkisi` ad alanı ve `maas_akisi_*` `localStorage` anahtarları geriye dönük korunur.)

---

## 1. Proje Özeti & Kırmızı Çizgiler

- **Derleme Adımı Yok (Zero-Build):** Bundler, transpiler veya sunucu gerekmez; `index.html` doğrudan tarayıcıda açılır. Tüm modüller `defer` ile yüklenen IIFE yapısındadır ve `window.MaasAkisi` (`App`) ad alanı altında toplanır. Tek harici bağımlılık vendored `src/vendor/exceljs.min.js` (v4.4.0) olup yalnızca ihtiyaç anında lazy-load edilir.
- **%100 `localStorage` Gizlilik Yaklaşımı:** Tüm finansal veriler tarayıcı içinde saklanır (`maas_akisi_v1`). Hiçbir kullanıcı verisi harici sunucuya gönderilmez. Dış ağ çağrısı yalnızca iki opsiyonel/anonim noktada yapılır: (1) `ratesService.js` (kamuya açık kur JSON'ları, sıfır kullanıcı verisi), (2) kullanıcı isterse kendi API anahtarıyla (BYOK) `aiAssistantModule.js`.
- **Taslak B Sade Yerleşim Kuralı:** Ana ekrana (Özet) yeni kart yığmak yasaktır. Özet sekmesi `overview` (Genel Akış) / `today` (Bugün & Yaklaşanlar) / `plan` (Tampon & Plan) / `assets` (Varlık & Kartlar) odak geçişleriyle sade tutulur; gelişmiş opsiyonel araçlar ve ayarlar `toolsAndBackupView.js` altında katlanır bölümlerde yaşar.
- **Tek Merkezli Hesaplama (`selectorHub.js`):** Gelir/gider toplamları, nakit akışı, günlük güvenli limit, tampon/hedef/borç özetleri, Net Servet/varlık dağılımı/kart kesim özetleri, kişisel enflasyon nabzı ve emek saati hesaplamalarının tamamı `App.Hub.getSnapshot()` (state referansına göre memoized) üzerinden geçer. Görünümler, Excel raporu ve AI bağlam özeti kendi ayrı hesabını türetmez.
- **Tam Geriye Dönük Uyumluluk:** Eski `localStorage` kayıtları ve v0/v1 JSON yedekleri `migrations.js` (`migrateState`) ile v2 şemasına kayıpsız taşınır; `validateImportedPayload` bozuk/eksik dosyalarda mevcut veriyi korur. Tüm parasal tutarlar state içinde temel para birimi olarak **TRY** (`*Try`) cinsinden tutulur.

---

## 2. Dosya & Modül Haritası

### Kök, Veri, Bileşen & Vendor
- `index.html` — Uygulama iskeleti, üst çubuk, masaüstü/mobil sekmeler, ortak modal, AI çekmecesi ve `defer` script yükleme sırası.
- `manifest.json` / `sw.js` / `.nojekyll` / `assets/icons/` / `README.md` / `.gitignore` / `package.json` — GitHub Pages alt klasör (`./`) uyumlu kurulabilir çevrimdışı PWA manifesti, `SKIP_WAITING` akıllı güncelleme destekli cache-first Service Worker, gerçek PNG uygulama ikonları (`192`, `512`, `maskable-512`, `apple-touch-icon`, `favicon`, `og-image`) ve vendored `exceljs` meta kaydı.
- `src/data/defaults.js` — Varsayılan kategoriler, etiketler, kurlar (`TRY/USD/EUR/RUB/GOLD`), 6 imza tema + `LEGACY_THEME_MAP`/`resolveThemeId`, 3 hayat profili, popüler abonelikler ve `createInitialState()`.
- `src/i18n/i18n.js` / `src/i18n/localesBundle.js` / `locales/{tr,en,ru}.json` — Merkezi çoklu dil motoru (`TR · EN · RU`, 2.594 eşleşen anahtar), `file:///` + çevrimdışı için gömülü sözlük paketi (`localesBundle.js`), `t(key, params)`, `trNumberSuffix` Türkçe sayı ünlü uyumu, `Intl` sayı/tarih biçimlendirme, eski yerel veride varsayılan `tr` koruması ve ilk açılışta `navigator.language` algılama.
- `src/components/icons.js` — Çevrimdışı çalışan dahili SVG ikon seti (`App.Icons.renderIcon`).
- `src/components/ui.js` — Ortak modal (`openModal`/`closeModal`) ve aksiyon destekli toast bildirimi (`showToast`).
- `src/vendor/exceljs.min.js` — Vendored ExcelJS kütüphanesi (ilk açılışta yüklenmez, `ensureExcelJs()` ile lazy-load edilir).

### `src/app/`
- `src/app/app.js` — Uygulama başlatıcısı, sekme yönlendirme (`overview | income | plans | subscriptions | categories | settings`), üst çubuk olayları, tema/gizlilik senkronu ve başlangıçta demo/kur tetikleyicileri.

### `src/state/`
- `src/state/migrations.js` — Şema v2 sürümleme (`CURRENT_SCHEMA_VERSION = 2`), v0/v1 → v2 migrasyonu, alan sanitizasyonu, migrasyon öncesi güvenlik yedeği ve JSON içe aktarım doğrulaması.
- `src/state/store.js` — Merkezi immutable-benzeri state yönetimi, otomatik `localStorage` (`maas_akisi_v1`) kaydı, pub/sub (`subscribe`), tüm CRUD/devir/yedekleme aksiyonları ve temel bütçe seçicileri.
- `src/state/selectorHub.js` — Memoized tek merkezli veri omurgası (`App.Hub.getSnapshot()`), dönem hafıza ipuçları, tahmini akış, kişisel enflasyon nabzı, emek saati biçimleyicileri ve `buildAiContextSummary()`.

### `src/utils/`
- `src/utils/formatters.js` — TRY ↔ USD/EUR/RUB dönüşümü, `formatMoney`/`formatAssetAmount`, Gizlilik Modu (`maas_akisi_privacy_v1`), aktif dil `Intl` yerel tarih/sayı biçimleme ve maaş günü geri sayımı.
- `src/utils/ratesService.js` — API anahtarsız, 3 yedekli kaynakla (jsDelivr, Cloudflare Pages, open.er-api) USD/EUR/RUB/GOLD kur çekme ve 6 saatlik otomatik güncelleme motoru.
- `src/utils/cashflow.js` — Çoklu gelir sıklıkları (`monthly|biweekly|weekly|yearly|once`), hafta sonu kuralı (`prev_friday|next_monday`), takvim olayları ve Nakit Dip Noktası Radarı hesabı (kesilmiş ekstre öncelikli).
- `src/utils/calendarExport.js` — Yaklaşan ödemeler ve açık alacaklar için 1 gün önceden hatırlatmalı RFC-5545 `.ics` takvim ihracı (Göz Modu uyumlu).
- `src/utils/cryptoBackup.js` — Faz 12 Web Crypto API (PBKDF2-SHA256 + AES-256-GCM) şifreli kasa yedeği (`.denkva`, eski `.maas` geriye dönük destekli) şifreleme, çözme ve parola modalları (parola asla saklanmaz).
- `src/utils/backup.js` — JSON (`denkva-yedek-*.json`) ve şifreli kasa (`denkva-yedek-*.denkva`, eski `.maas` uyumlu) yedek indir/geri yükle, UTF-8 BOM'lu CSV dökümü ve 14 günlük akıllı yedek koruması (`getSmartBackupReminder`).
- `src/utils/printReport.js` — Koyu temalarda da Sade Kağıt (A4) yönetici özeti üreten `@media print` / PDF dönem karnesi (Göz Modu maskeli).
- `src/utils/excelExport.js` — Lazy-load ExcelJS ile aktif para biriminde 6 sekmeli formüllü `.xlsx` raporu (`Özet Dashboard`, `Gelirler`, `Giderler`, `Abonelikler`, `Dönem Arşivi`, `Varlık & Kartlar`).

### `src/features/` — Ana Sekmeler & Görselleştirme
- `src/features/expenses/expensesView.js` — Özet & Giderler ana ekranı: odak geçişi (`overview|today|plan|assets`), Nakit Dip Radarı, hızlı arama/filtre/sayfalama, harcama modalı (opsiyonel hesap/kart bağlantılı) ve geri alma.
- `src/features/income/incomeView.js` — Tekli/çoklu gelir yönetimi, sabit/değişken (min–max) tutarlar, Alındı/Bekleniyor durumu ve nakit akışı takvimi.
- `src/features/budget-models/budgetModelsView.js` — 4 bütçe modeli (`50_30_20`, `pay_yourself_first`, `zero_based`, `daily_limit`) analizi, hedef yüzde ayarları ve aktif dile (`TR/EN/RU`) anlık bağlanan 30 saniyelik sesli + altyazılı video anlatım modalı ve gömülü rehber oynatıcısı (`assets/videos/`).
- `data/subscription-catalog.json` — Harici, güncellenebilir, bölge destekli (`TR`, `GLOBAL`, `RU`) abonelik plan kataloğu (`updatedAt: "2026-12"`, çoklu plan ve döviz desteği; `sw.js` içinde Network-First).
- `src/features/subscriptions/subscriptionsView.js` — Gelişmiş abonelik panosu (4'lü KPI + kategori dağılım çubuğu, durum/kategori/kart filtresi, sıralama, ortak paket → Alacaklarım aktarımı, mükerrer korumalı Ödendi/Gidere İşle, Fiyat Güncelle/zam geçmişi, `.ics` takvim ihracı ve çoklu plan çipli katalog modalı).
- `src/features/categories/categoriesView.js` — Kategori ekleme, düzenleme, renk/ikon seçimi ve güvenli silme.
- `src/features/visualizations/visualizationsView.js` — Görselleştirme kabuğu (Sankey / Donut / Kavanoz geçişi).
- `src/features/visualizations/sankeyChart.js` — Gelirden kategorilere/kalana akış gösteren SVG Sankey şeması.
- `src/features/visualizations/donutChart.js` — Kategori dağılımlı SVG halka grafik.
- `src/features/visualizations/jarsView.js` — Kategori bazlı kavanoz/cüzdan görünümü.

### `src/features/settings/` & `src/features/ai/`
- `src/features/settings/toolsAndBackupView.js` — Ayarlar, JSON/Excel/CSV yedekleme, Demo Modu, Emek Saati ayarı ve Taslak B katlanır gelişmiş araçlar paneli.
- `src/features/settings/currencyModal.js` — USD/EUR/Altın kur ayar penceresi, canlı kur yenileme ve otomatik güncelleme anahtarı.
- `src/features/settings/themeGalleryModule.js` — Görünüm Stüdyosu modalı: 6 imza tema canlı mini cam önizleme kartı + Atmosfer Hareketi, Cam Derinliği (`matte|balanced|crystal`) ve Bütçe Nabzı Işığı ayarları.
- `src/features/ai/aiAssistantModule.js` — BYOK istemci katmanı (Gemini, OpenAI, Custom endpoint — metin ve Vision görsel desteği) ve API çağrı yöneticisi.
- `src/features/ai/receiptScannerModule.js` — Faz 12 BYOK 📷 Fiş & Dekont Okuyucu: sürükle-bırak / dosya / `Ctrl+V` ekran görüntüsü, yerel Canvas 1280px JPEG 0.82 optimizasyonu ve tek onay formu + 5 sn Undo.
- `src/features/ai/aiDrawerModule.js` — Ana akış AI Asistan çekmecesi, çevrimdışı yerel fallback öneri motoru ve metinden toplu harcama onay akışı.

### `src/features/optional/`
- `src/features/optional/quickEntryBar.js` — Özet üstünde tek satır metinle hızlı harcama girişi, anahtar kelimeyle otomatik kategori tahmini ve sık kullanılanlar.
- `src/features/optional/statementImportModule.js` — %100 yerel banka ekstresi içe aktarma (`.xlsx`, `.csv`, `.tsv`, metin), TR kategori kuralları ve tek tık geri alma.
- `src/features/optional/periodCloseModule.js` — 15 sn Dönem Devir Sihirbazı, dönem karnesi arşivi (`periodHistory`), önceki dönem kıyas şeridi ve yazdırılabilir özet.
- `src/features/optional/bufferModule.js` — Tampon / Kıt Günler Kavanozu (TRY/USD/EUR/GOLD varlık desteği, yatırma/çekme geçmişi).
- `src/features/optional/goalsModule.js` — Hedef Kavanozları (varlık türü destekli canlı değerleme, hedef tarihi ve ilerleme çubuğu).
- `src/features/optional/debtsModule.js` — Aktif Borçlar takibi ve Kartopu (en küçük bakiye) vs. Çığ (en yüksek faiz) borç kırma simülatörü.
- `src/features/optional/assetsAndCardsModule.js` — Faz 10 Varlık & Kartlar alt sekmesi: Net Servet özeti (kavanoz çift sayım anahtarı, TL/Döviz/Altın dağılımı, arşiv trend çizgisi), 4 türlü hesap/kart CRUD, hesaplar arası transfer/ekstre ödeme ve Alacaklarım tahsilat akışı.
- `src/features/optional/lifeTimelineModule.js` — 12 Aylık Yaşam Zaman Çizelgesi ve planlı hayat olayları (`once_amount`, `recurring_amount`, `income_pct`).
- `src/features/optional/miniCalendarModule.js` — Bugün odağında tıklanabilir 30 günlük mini nakit/ödeme takvimi.
- `src/features/optional/wrappedStoryModule.js` — Dönem sonu Wrapped hikaye slaytları ve harici kütüphanesiz HTML5 Canvas PNG kart indirme.
- `src/features/optional/commandPaletteModule.js` — Faz 11 masaüstü `Ctrl+K` / `Cmd+K` Komut Paleti: hızlı aksiyonlar, sekme/odak geçişleri ve Göz Modu uyumlu canlı kayıt araması.
- `src/features/optional/onboardingWizardModule.js` — 2 aşamalı İlk Karşılama Sihirbazı (Karşılama + 5 opsiyonel adım, 4 profil uyarlaması, `maas_akisi_onboarding_meta_v1` ve mevcut veri koruması).
- `src/features/optional/guidedTourModule.js` — 5 duraklı sakin Spotlight Keşif Turu (tur teklif kartı, klavye desteği, masaüstü akıllı konumlama ve 640px altı sabit mobil alt kart).
- `src/features/optional/pinLockModule.js` — İsteğe bağlı 4 haneli yerel PIN kilidi (tuzlu SHA-256, yoğun buzlu cam ekran, 5 hatada 30 sn bekleme, çift onaylı sıfırlama).
- `src/features/optional/demoModeModule.js` — Gerçek veriyi `maas_akisi_pre_demo_backup` altına kilitleyen sıfır riskli Demo Modu.
- `src/features/optional/projectionModule.js` — "Maaşım Ne Kadar Dayanır?" günlük yakım hızı ve dönem sonu projeksiyonu.
- `src/features/optional/abCompareModule.js` — "A vs. B" iki harcama senaryosu yan yana karşılaştırma modülü.
- `src/features/optional/leakRadarModule.js` — Eşik altı (`leakThresholdTry`) küçük ve sık harcama sızıntı radarı.
- `src/features/optional/simulatorModule.js` — "Bunu Alırsam Ne Olur?" tekil harcama etki simülatörü.
- `src/features/optional/installmentsModule.js` — Aylık sabit gider ve kalan ay takipli taksit modülü.
- `src/features/optional/priorityModule.js` — Harcamalarda Kritik vs. Ertelenebilir öncelik filtresi ve özeti.
- `src/features/optional/quickPasteModule.js` — SMS / kısa metin yapıştırarak çoklu harcama ayrıştırma modülü.
- `src/features/optional/profilesModule.js` — 3 hazır hayat profilini (yalnızca ayarlar veya örnek verilerle) uygulama modülü.
- `src/features/optional/shareCardModule.js` — Tutarları gizleyip yalnızca oranları gösteren paylaşım kartı.

### `src/theme/`
- `src/theme/theme.css` — Açık/koyu temel renkler ve Materiality 2.0 cam/ışık tokenları (`--glass-blur`, `--glass-surface`, `matte|balanced|crystal`).
- `src/theme/themes.css` — 6 imza tema paleti (`xmas_north`, `velvet_night`, `xmas_fireplace`, `obsidian_gold`, `xmas_winter`, `light`), atmosfer ortam ışığı ve Görünüm Stüdyosu stilleri.
- `src/theme/styles.css` — Mobil öncelikli tüm bileşen stilleri, Materiality 2.0 cam yüzey kuralları, responsive kırılımlar (480px dahil) ve baskı/erişilebilirlik kuralları.
- `src/theme/atmosphereEngine.js` — GPU dostu tek `<canvas>` canlı atmosfer motoru (DPR ≤ 1.5, `visibilitychange` uyku, `prefers-reduced-motion`/Statik tek kare durdurma, 6 temaya özel sahne).
- `src/theme/themeFx.js` — `AtmosphereEngine` köprüsü ve hafif aksiyon ışıltısı (`triggerSparkle`, geriye uyumlu).

---

## 3. Mevcut Şema & Özellikler (Faz 1–12 + Son Paketler)

**Temel Şema (`schemaVersion: 2`, `localStorage: maas_akisi_v1`):**
- **Görünüm & Tercihler:** `theme`, `themeId` (`xmas_north|velvet_night|xmas_fireplace|obsidian_gold|xmas_winter|light`), `fxIntensity` (`vivid|calm|static`), `reduceMotion`, `glassDepth` (`matte|balanced|crystal`), `budgetPulseLight` (opsiyonel boolean), `currency` (`TRY|USD|EUR`), `rates` (`USD|EUR|GOLD`), `ratesMeta` (`autoUpdate`, `lastUpdatedAt`, `source`), `payday`, `vizMode`, `budgetModel`, `savingsTargetPct`, `focusView` (`overview|today|plan|assets`), `netWorthIncludeJars`, `leakThresholdTry`, `workHours` (`enabled`, `monthlyHours`), `modules` (opsiyonel modül anahtarları), `aiConfig`.
- **Finansal Koleksiyonlar (tüm tutarlar TRY):** `incomeMode` (`single|items`), `singleIncomeTry` + seçenekler, `incomeItems[]` (+ opsiyonel `accountId`), `categories[]`, `categoryLimits` (`{ [catId]: limitTry }`), `tags[]`, `expenses[]` (+ opsiyonel `accountId`, `wasCreditCard`, `isRecurring`, `cardInstallmentId`, `installmentNumber`, `installmentCount`), `subscriptions[]` (+ `previousAmountTry`, `lastAmountChangeAt`), `installments[]` (+ opsiyonel `accountId`), `cardInstallments[]` (`accountId`, `totalAmountTry`, `installmentCount`, `currentInstallment`, `remainingInstallments`, `monthlyAmountTry`, `startPeriod`, `currentExpenseId`), `buffer` (`balanceTry`, `periodNetTry`, `assetType`, `assetAmount`, `history[]`), `goals[]`, `debts[]`, `accounts[]` (`bank|cash|investment|credit_card`, `costBasisTry`, `billedDebtTry`), `cardPaymentsPeriodTry`, `receivables[]` (`open|collected`), `lifeEvents[]`, `periodHistory[]` (son 24 dönem, `netWorthTry` ve `itemBaselinesTry` dahil).
- **Yedek Takibi:** `lastBackupAt`, `restoredFromBackupAt`, `dirtySinceBackup`, `backupMeta` (`{ lastBackupAt, changesSinceBackup, dismissedAt }`).
- **Yardımcı `localStorage` Anahtarları:** `maas_akisi_lang_v1` (Dil tercihi `tr|en|ru`), `maas_akisi_privacy_v1` (Göz Modu), `maas_akisi_pin_lock_v1` (tuzlu SHA-256 PIN kilidi), `maas_akisi_pre_migration_backup` (migrasyon öncesi yedek), `maas_akisi_demo_active` / `maas_akisi_pre_demo_backup` (Demo), `maas_akisi_onboarding_meta_v1` / `maas_akisi_onboarding_done` (İlk Kurulum & Keşif Turu bayrakları).

**Aktif Özellik Özeti:**
- **Çoklu Gelir:** Tek gelir veya çoklu kalem; sabit/değişken (min–max), 5 sıklık, hafta sonu kaydırma kuralı, `received`/`expected` durumu ve nakit dip radarı.
- **Gider, Arama & Filtre:** Kategori, etiket, `paid`/`upcoming` durum, `critical`/`flexible` öncelik, canlı metin arama, sayfalama, hızlı giriş çubuğu ve mobil FAB.
- **Abonelikler:** Popüler şablonlar, aylık/yıllık faturalama, yenileme günü, aktif/pasif ve ödeme durumu.
- **Kurlar (`TRY/USD/EUR/GOLD`):** `ratesService.js` ile 6 saatte bir otomatik ve API anahtarsız güncelleme, 3 yedekli kaynak, çevrimdışı/manuel koruma.
- **Tampon & Hedef Kavanozları:** `TRY`, `USD`, `EUR`, `GOLD` varlık türü desteği; güncel kurlardan canlı TL karşılığı (`getBufferLiveValueTry`, `getGoalLiveSavedTry`).
- **Aktif Borçlar + Strateji:** Kart, kredi ve kişisel borç takibi; Kartopu vs. Çığ bitiş süresi ve borç bitince serbest kalacak aylık nakit hesabı.
- **15 sn Devir Sihirbazı:** Dönem kapatma, artan tutarı tampona/hedefe/yeni döneme devretme, tek seferlik kalemleri temizleme ve `periodHistory` karnesi oluşturma.
- **%100 Yerel Ekstre İçe Aktarım:** `.xlsx`/`.csv`/`.tsv`/metin dosyalarını cihaz içinde ayrıştırma, TR anahtar kelime kategori eşleştirme ve tek tıkla geri alma (`undoStatementImport`).
- **12 Aylık Yaşam Zaman Çizelgesi:** Gelecek 12 aya tek seferlik, tekrarlayan veya gelir yüzdeli hayat olayları ekleyip nakit etkisini izleme.
- **Kişisel Enflasyon Nabzı:** Arşivde en az 2 dönem varsa son dönemi önceki dönem ortalamasıyla kıyaslayıp sepet artışını ve en çok yükselen 2 kategoriyi gösterir.
- **Emek Saati Modu:** Aylık çalışma saatine göre harcamaların saat/dakika ve iş günü karşılığını gösterir (`formatLaborShort`/`formatLaborSentence`).
- **Wrapped Hikayesi:** Dönem özetini hikaye kartlarına dönüştürür ve HTML5 Canvas ile PNG olarak indirir.
- **Gizlilik (Göz) Modu:** Tek tıkla tüm parasal tutarları `••••` olarak maskeler.
- **Demo Modu:** Gerçek veriyi ayrı anahtara yedekleyip zengin örnek veriyle önizleme sunar; çıkışta gerçek veriyi birebir geri yükler.
- **Lazy-Load ExcelJS Dışa Aktarma:** İlk açılış maliyetini sıfır tutarak `exceljs.min.js`'i tıklama anında yükler ve 6 sekmeli formüllü `.xlsx` indirir (`Varlık & Kartlar` dahil).
- **BYOK Asistan Çekmecesi:** Gemini/OpenAI/Custom desteği, anahtar yoksa çevrimdışı yerel öneri motoru ve metinden toplu harcama onay akışı.
- **Faz 10 — Varlık & Kartlar, Net Servet & Alacaklarım:** `Özet → Varlık & Kartlar` alt sekmesi; tek merkezli Net Servet hesabı (`Hesaplar + [opsiyonel Kavanozlar] − Aktif Borçlar − Kredi Kartları`; bekleyen alacaklar `pendingReceivablesTry` olarak ayrı gösterilir ve ancak tahsil edilip hesaba aktarıldığında net servete girer), TL/Döviz/Gram Altın dağılım çubuğu, arşiv `netWorthTry` trend çizgisi, 4 türlü hesap/kart (Vadesiz Banka, Nakit Cüzdan, TRY/USD/EUR/Altın Yatırım, Kredi Kartı kesim/son ödeme motoru), hesaplar arası transfer & ekstre ödeme (5 sn Undo), Hızlı Giriş/Gider/Gelir/Ekstre İçe Aktarım formlarında opsiyonel `accountId` bağlantısı, kredi kartı son ödemelerinin Nakit Dip Radarı & Mini Takvim entegrasyonu ve tek tıkla tahsil edilebilir Alacaklarım listesi.
- **Faz 11 — Dijital Zarf Limitleri, Zam Dedektörü & `Ctrl+K` Komut Paleti:** İsteğe bağlı kategori aylık limitleri (`categoryLimits`, `App.Hub.getCategoryLimitStatuses()`, sıfır kalabalık kuralıyla yalnızca limitli kategorilerde zarf şeridi ve Donut/Kavanoz içi ince ilerleme çubuğu); abonelik tutar artışı (`previousAmountTry`, `lastAmountChangeAt`) ve dönem arşivi kıyaslamasıyla (%5+) Fatura/Abonelik Zam Dedektörü (`priceHikes`); global `Ctrl+K`/`Cmd+K` Spotlight komut paleti (aksiyonlar, sekme geçişleri, Göz Modu uyumlu canlı kayıt arama).
- **Faz 12 — AES-GCM Şifreli Kasa Yedeği (`.maas`), Akıllı Yedek Hatırlatıcı & BYOK 📷 Fiş/Dekont Okuyucu:** Yerleşik Web Crypto API (PBKDF2-SHA256 250k + AES-256-GCM, 16B salt, 12B iv) ile parola korumalı `.maas` kasa yedekleme/geri yükleme (parola saklanmaz, `crypto.subtle` yoksa güvenli bilgilendirme); `backupMeta` üzerinden 14+ gün veya 20+ değişiklikte `⚙️` uyarı noktası ve tek satırlık yedekleme/erteleme şeridi (Demo Modu sayacı artırmaz); mevcut BYOK anahtarı tanımlıysa Hızlı Giriş ve `Ctrl+K` içinde açılan, Canvas 1280px JPEG 0.82 optimizasyonlu, sürükle-bırak/dosya/`Ctrl+V` destekli Fiş & Dekont Okuyucu + 5 sn Undo.
- **Son Güncelleme — Güvenilirlik, Günlük Akışlar & Çevrimdışı PWA:** Komut Paleti Wrapped düzeltmesi, ekstre içe aktarımda satır bazlı para birimi algılama, kredi kartı ekstre ödemesi ve kart silme ↔ `cashOnHandTry` senkronu, çoklu sekme `storage` koruması, sabit kira/fatura hariç değişken yakım hızlı Projeksiyon, kredi kartından tek tıkla 2–12 taksit planı (+ 5 sn Undo), "Ekstreyi Kes" (`billedDebtTry` vs güncel dönem ayrımı), tekrarlayan giderler (`isRecurring` + Devir Sihirbazı aktarımı), ortak masraf → Alacaklarım köprüsü, Hızlı Giriş `450+180` toplama + canlı tutar önizleme, altın/döviz alış maliyeti kâr/zarar rozeti, `.ics` takvim ihracı, tam sayfa yenilemeyen akıcı gider araması ve `sw.js` + ikonlarla çevrimdışı PWA desteği.
- **Tasarım Fazı B — Canlı Atmosfer Motoru, 6 İmza Tema & Görünüm Stüdyosu:** Tek `<canvas>` (DPR ≤ 1.5) GPU dostu atmosfer motoru (`atmosphereEngine.js`), `visibilitychange` otomatik durdurma ve `prefers-reduced-motion`/Kapalı modunda statik tek kare; Materiality 2.0 cam yüzey tokenları (`glassDepth: matte|balanced|crystal`) ve `html` arka plan / şeffaf `body` katman ayrımı; 6 imza tema (`Kuzey Masalı`, `Gece Kadifesi`, `Sıcak Şömine`, `Obsidyen Altın`, `Kış Masalı`, `Sade Kağıt`) + `LEGACY_THEME_MAP` geriye dönük eşlemesi; opsiyonel `Bütçe Nabzı Işığı` (`budgetPulseLight`); Görünüm Stüdyosu modalı ve `Ctrl+K` Komut Paleti aksiyonu; `sw.js` önbellek sürümü `maas-akisi-shell-v2-2026-12-c`.
- **İlk Karşılama Sihirbazı & Sakin Keşif Turu:** Mevcut verisi olan kullanıcıyı ve Demo Modu'nu asla rahatsız etmeyen `onboardingCompleted` / `tourCompleted` korumalı akış; Karşılama + 5 opsiyonel adımlı profil uyarlamalı kurulum sihirbazı (`applyOnboardingWizard` tek atomik yazım, `isRecurring` sabit giderler, opsiyonel borç/abonelik/başlangıç hesabı) ve kurulum sonrası teklif edilen 5 duraklı Spotlight keşif turu (640px altı sabit mobil kart); `⚙️ Araçlar`, boş Hoş Geldin kartı ve `Ctrl+K` Komut Paleti'nden manuel tekrar başlatma; `sw.js` önbellek sürümü `maas-akisi-shell-v2-2026-12-d`.
- **Gerçek Kredi Kartı Taksitli Alışveriş Motoru (`cardInstallments[]`):** Gider ekleme modalında yalnızca kredi kartı seçilince açılan hızlı çipler (`Peşin, 2, 3, 6, 9, 12` + özel giriş) ve canlı limit blokesi önizlemesi; bu dönem giderine/borcuna yalnızca bu ayın taksidi (`💳 x/y Taksit`) eklenirken Kalan Limit ve Net Servet toplam yükümlülüğü (dönem borcu + gelecek taksit blokesi) çift sayım olmadan tek kez düşer; Nakit Dip Radarı son ödemede yalnızca bu dönemin borcunu (`billedDebtTry` varsa onu) kullanır; kart içi katlanabilir aktif taksit listesi (Göz Modu uyumlu + 5 sn Undo), 12 Aylık Çizelge gelecek ay taksit yansıması + bitiş rahatlama rozeti, Devir Sihirbazı'nda otomatik `x+1/y` taşıma & bitiş kutlaması, Excel/JSON/AI/Demo entegrasyonu; `sw.js` önbellek sürümü `maas-akisi-shell-v2-2026-12-e`.
- **Cila & Güvenlik Paketi (A4 Yazdırma/PDF, Zarif Boş Ekranlar, Yerel PIN Kilidi & 14 Gün Yedek Koruması):** Her temada temiz Sade Kağıt A4 dönem karnesi (`printReport.js` + `@media print`, 4 KPI, kategori çubukları, borç/kart taksit özeti, Göz Modu maskeli); 6 ana görünümde `App.UI.renderEmptyState` cam boş durum kartları; isteğe bağlı 4 haneli tuzlu SHA-256 yerel PIN kilidi (`pinLockModule.js`, klavye + 390px dairesel tuş takımı, çift onaylı sıfırlama, `🔒 Şimdi Kilitle`); 3+ kayıtta 14+ gün veya yedeksiz durumda Genel Akış'ta `7 Gün Ertele` destekli tek satır yedek koruma şeridi.
- **Marka Güncellemesi — Denkva:** Tüm kullanıcı arayüzü, PWA kimliği (`manifest.json`), baskı/PDF, Excel (`.xlsx`), `.ics` takvim, Wrapped/Paylaşım kartları ve AI Asistan metinleri **Denkva** olarak güncellendi; yeni yedekler `denkva-yedek-YYYY-AA-GG.denkva` / `.json` olarak iner, geri yükleme `.denkva` + eski `.maas` + `.json` dosyalarını sorunsuz kabul eder; `localStorage` anahtarları (`maas_akisi_*`) ve `window.MaasAkisi` ad alanı sıfır veri kaybı için korundu.
- **GitHub Pages & Tam PWA Yayın Hazırlığı:** Tüm varlık yolları `./` göreceli doğrulandı, kök dizine `.nojekyll`, `.gitignore` ve Türkçe `README.md` eklendi; `manifest.json` (`id/start_url/scope: "./"`, `any` + `maskable` PNG ikonlar) ve `index.html` (Apple/Android mobil meta + Open Graph + `og-image.png`) güncellendi; `assets/icons/` altına gerçek Denkva PNG ikonları (`Katmanlı Kasa D`) üretildi; `sw.js` + `app.js` içine `SKIP_WAITING` tabanlı sakin cam güncelleme bildirimi ("Denkva güncellendi — Yenile") eklendi.
- **Profesyonel Abonelikler & Harici Plan Kataloğu:** `data/subscription-catalog.json` (14 servis, Aralık 2026 TR referans planları, `sw.js` Network-First); `selectorHub.js` üzerinden tek merkezli `subscriptionsSummary` (Gerçek Aylık Yük, Yıllık Maliyet, Bu Ay Kalan Çekim, En Yakın Ödeme, kategori dağılım çubuğu); eski aboneliklerle tam geriye dönük uyumlu `status` (`active|trial|paused`), `trialEndDate`, `billingCycle` (`monthly|quarterly|yearly`), `nativeCurrency/nativeAmount` (canlı kur dönüşümü), `shared` (ortak paket + kalan payı tek tıkla Alacaklarım'a aktarma), bağlı kart/hesap, mükerrer korumalı `Ödendi / Gidere İşle`, `Fiyat Güncelle / Zam Geçmişi` ve `exportSubscriptionsIcs()` (1 gün öncesi alarmlı `.ics`).
- **4 Bütçe Modeli İçin 3 Dilli (TR / EN / RU) Sesli & Altyazılı Video Anlatımları (`assets/videos/`):** 4 bütçe modelinin tamamı için 1280×720@30fps Materiality 2.0 hareketli grafikli ve senkronize altyazılı 12 adet `.mp4` anlatım videosu + 12 `poster.jpg` kapağı: Türkçe (`tr-TR-EmelNeural`, `50.000 ₺`), İngilizce (`en-US-AriaNeural`, `$5,000`, `-en.mp4`) ve Rusça (`ru-RU-SvetlanaNeural`, `150 000 ₽`, `-ru.mp4`); hem modal hem gömülü rehber oynatıcısı `preload="none"` ile yalnızca aktif dilin videosunu yükler, üst çubuktan dil değiştiğinde video duraklatılıp yeni dilin `src`/`poster` kaynağına `.load()` ile anında geçer; `sw.js` (`denkva-shell-v2-2026-12-p`) tüm `.mp4` ve `Range` isteklerini precache dışı tutup tamamen bypass eder.
- **Çoklu Dil (TR · EN · RU), RUB (`₽`) Para Birimi & Bölgesel Katalog:** `src/i18n/i18n.js` + `src/i18n/localesBundle.js` + `locales/{tr,en,ru}.json` (2.594 anahtar, 0 kaçak) ile hem `file:///` hem web/PWA'da sayfa yenilemeden anlık dil geçişi, üst çubukta kompakt `TR · EN · RU` seçici, mevcut `localStorage` kullanıcılarında varsayılan `tr` koruması ve ilk açılışta `navigator.language` algılama; dilden bağımsız para birimi seçimine `RUB (₽)` ve canlı kur desteği; `data/subscription-catalog.json` için `TR / GLOBAL / RU` bölgesel plan setleri + katalog içi bölge seçici; Kiril destekli `Inter` fontu, Aboneliklerde satır içi SVG ikonlar, Türkçe sayı ünlü uyumu (`trNumberSuffix`: `%29'u`), 390px mobil taşma koruması ve FAB için `148px` alt boşluk; `sw.js` (`denkva-shell-v2-2026-12-p`) `locales/*.json` + `localesBundle.js` + `i18n.js` ön-önbellekli.

---

## 4. Yeni Özellik Ekleme Kontrol Listesi

Her yeni veri alanı veya özellik eklendiğinde aşağıdaki standart noktalar sırasıyla kontrol edilmelidir:

1. **`src/data/defaults.js`:** Yeni state alanının varsayılan değeri `createInitialState()` içine eklendi mi? (Tutarlar mutlaka `*Try` cinsinden.)
2. **`src/state/migrations.js`:** Eski (v0/v1/mevcut v2) yedeklerden ve `localStorage`'dan gelen veriler için sanitizasyon ve güvenli varsayılan dönüşümü `migrateState()` içine eklendi mi? Gerekirse `validateImportedPayload()` güncellendi mi?
3. **`src/state/store.js`:** Ekle/güncelle/sil/geri al aksiyonları eklendi, `notify()` çağrıldı ve `App.Store` export nesnesine eklendi mi? Dönem devri (`closeCurrentPeriod`) veya profil/demo sıfırlama yeni alanı doğru işliyor mu?
4. **`src/state/selectorHub.js`:** Yeni özelliğin özet/hesaplamaları `getSnapshot()` içine eklendi mi? `buildAiContextSummary()` yeni veriyi kompakt biçimde özetliyor mu?
5. **`src/utils/backup.js`:** `exportJson()` içindeki `counts` ve gerekirse `exportCsv()` satırları yeni alanı kapsıyor mu?
6. **`src/utils/excelExport.js`:** Yeni alan `Özet Dashboard` veya ilgili `.xlsx` sekmesine aktif para birimine çevrilerek yansıtıldı mı?
7. **`src/features/ai/aiDrawerModule.js`:** Çevrimdışı yerel fallback motoru (`buildLocalFallbackReply`) yeni veriden anlamlı içgörü üretiyor mu?
8. **`index.html`:** Yeni bir `.js` dosyası oluşturulduysa `defer` listesine bağımlılık sırasına uygun eklendi mi? (Taslak B kuralı: ana ekrana ekstra kart yığmadan ilgili odak veya katlanır alana bağlandı mı?)
9. **Açık / Koyu Tema Kontrastı:** Sabit hex renkler yerine `theme.css` / `themes.css` CSS değişkenleri (`--bg-surface`, `--text-primary`, `--border-subtle` vb.) kullanıldı mı? Açık, koyu ve yılbaşı temalarında okunabilirlik korundu mu?
10. **480px Mobil Uyum:** `src/theme/styles.css` içinde `@media (max-width: 480px)` altında yatay taşma, sıkışan butonlar, modal/çekmece genişliği ve dokunma hedefleri doğrulandı mı? (Gizlilik Modu aktifken yeni tutarların `formatMoney`/`formatAssetAmount` ile maskelendiği kontrol edildi mi?)
