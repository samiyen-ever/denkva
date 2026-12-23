/* ==========================================================================
   Denkva v2 - Gelişmiş Abonelik Yönetimi & Harici Plan Kataloğu Modülü
   - data/subscription-catalog.json (Network-First + çevrimdışı fallback)
   - Çoklu plan çipleri, canlı döviz dönüşümü, Deneme/Duraklatıldı, Ortak Paket
   - Ödendi/Gidere İşle (mükerrer korumalı), Fiyat Güncelle & .ics Takvim
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const SERVICE_CATEGORIES = ['Eğlence', 'Yapay Zeka', 'Müzik', 'Bulut', 'Oyun', 'Yaşam', 'Diğer'];

  // Yerel file:// veya ilk yükleme anı için hafif yerleşik yedek katalog
  const FALLBACK_CATALOG = {
    updatedAt: '2026-12',
    updatedLabel: 'Aralık 2026',
    note: 'Referans TR fiyatları · Aralık 2026 (düzenlenebilir)',
    services: [
      {
        id: 'svc_youtube',
        name: 'YouTube',
        category: 'Eğlence',
        color: '#ff0000',
        short: 'YT',
        keywords: 'youtube premium video müzik google',
        plans: [
          { id: 'yt_lite', name: 'Premium Lite', amount: 79.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'yt_student', name: 'Öğrenci', amount: 79.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'yt_ind', name: 'Bireysel', amount: 119.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'yt_family', name: 'Aile', amount: 239.99, currency: 'TRY', cycle: 'monthly', sharedDefault: 6 },
          { id: 'yt_yearly', name: 'Bireysel Yıllık', amount: 1199.99, currency: 'TRY', cycle: 'yearly' },
        ],
      },
      {
        id: 'svc_gemini',
        name: 'Gemini (Google AI)',
        category: 'Yapay Zeka',
        color: '#4285f4',
        short: 'GM',
        keywords: 'gemini google ai yapay zeka ultra pro plus',
        plans: [
          { id: 'gm_plus', name: 'Google AI Plus', amount: 199.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'gm_pro', name: 'Google AI Pro', amount: 869.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'gm_ultra5', name: 'Google AI Ultra 5x', amount: 4749.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'gm_ultra20', name: 'Google AI Ultra 20x', amount: 8999.99, currency: 'TRY', cycle: 'monthly' },
        ],
      },
      {
        id: 'svc_chatgpt',
        name: 'ChatGPT',
        category: 'Yapay Zeka',
        color: '#10a37f',
        short: 'GP',
        keywords: 'chatgpt openai yapay zeka plus pro',
        plans: [
          { id: 'gpt_plus_usd', name: 'Plus (Canlı Kur)', amount: 20, currency: 'USD', cycle: 'monthly' },
          { id: 'gpt_plus_appstore', name: 'Plus (App Store TR)', amount: 999.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'gpt_pro', name: 'Pro', amount: 200, currency: 'USD', cycle: 'monthly' },
        ],
      },
      {
        id: 'svc_claude',
        name: 'Claude',
        category: 'Yapay Zeka',
        color: '#d97757',
        short: 'CL',
        keywords: 'claude anthropic yapay zeka pro max',
        plans: [
          { id: 'cl_pro', name: 'Pro', amount: 20, currency: 'USD', cycle: 'monthly' },
          { id: 'cl_max', name: 'Max', amount: 100, currency: 'USD', cycle: 'monthly' },
        ],
      },
      {
        id: 'svc_spotify',
        name: 'Spotify',
        category: 'Müzik',
        color: '#1db954',
        short: 'SP',
        keywords: 'spotify müzik podcast duo aile öğrenci',
        plans: [
          { id: 'sp_student', name: 'Öğrenci', amount: 60, currency: 'TRY', cycle: 'monthly' },
          { id: 'sp_ind', name: 'Bireysel', amount: 115, currency: 'TRY', cycle: 'monthly' },
          { id: 'sp_duo', name: 'Duo', amount: 159, currency: 'TRY', cycle: 'monthly', sharedDefault: 2 },
          { id: 'sp_family', name: 'Aile', amount: 199, currency: 'TRY', cycle: 'monthly', sharedDefault: 6 },
        ],
      },
      {
        id: 'svc_netflix',
        name: 'Netflix',
        category: 'Eğlence',
        color: '#e50914',
        short: 'NF',
        keywords: 'netflix dizi film temel standart özel premium',
        plans: [
          { id: 'nf_basic', name: 'Temel', amount: 259.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'nf_std', name: 'Standart', amount: 389.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'nf_prem', name: 'Özel / Premium', amount: 499.99, currency: 'TRY', cycle: 'monthly', sharedDefault: 4 },
        ],
      },
      {
        id: 'svc_prime',
        name: 'Amazon Prime',
        category: 'Eğlence',
        color: '#00a8e1',
        short: 'AP',
        keywords: 'amazon prime video kargo alışveriş',
        plans: [{ id: 'ap_monthly', name: 'Aylık', amount: 99.9, currency: 'TRY', cycle: 'monthly' }],
      },
      {
        id: 'svc_disney',
        name: 'Disney+',
        category: 'Eğlence',
        color: '#113ccf',
        short: 'D+',
        keywords: 'disney plus dizi film reklamlı reklamsız',
        plans: [
          { id: 'dp_ads', name: 'Reklamlı', amount: 249.9, currency: 'TRY', cycle: 'monthly' },
          { id: 'dp_noads', name: 'Reklamsız', amount: 449.9, currency: 'TRY', cycle: 'monthly' },
          { id: 'dp_ads_yr', name: 'Reklamlı Yıllık', amount: 2499, currency: 'TRY', cycle: 'yearly' },
          { id: 'dp_noads_yr', name: 'Reklamsız Yıllık', amount: 4499, currency: 'TRY', cycle: 'yearly' },
        ],
      },
      {
        id: 'svc_hbomax',
        name: 'HBO Max (eski BluTV)',
        category: 'Eğlence',
        color: '#7c3aed',
        short: 'HB',
        keywords: 'hbo max blutv dizi film standart özel',
        plans: [
          { id: 'hbo_basic', name: 'Reklamlı Temel', amount: 199.9, currency: 'TRY', cycle: 'monthly' },
          { id: 'hbo_std', name: 'Standart', amount: 259.9, currency: 'TRY', cycle: 'monthly' },
          { id: 'hbo_prem', name: 'Özel', amount: 349.9, currency: 'TRY', cycle: 'monthly' },
        ],
      },
      {
        id: 'svc_apple_music',
        name: 'Apple Music',
        category: 'Müzik',
        color: '#fa243c',
        short: 'AM',
        keywords: 'apple music müzik öğrenci bireysel aile',
        plans: [
          { id: 'am_student', name: 'Öğrenci', amount: 49.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'am_ind', name: 'Bireysel', amount: 89.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'am_family', name: 'Aile', amount: 149.99, currency: 'TRY', cycle: 'monthly', sharedDefault: 6 },
        ],
      },
      {
        id: 'svc_icloud',
        name: 'iCloud+',
        category: 'Bulut',
        color: '#0ea5e9',
        short: 'iC',
        keywords: 'icloud apple depolama bulut yedek',
        plans: [
          { id: 'ic_50', name: '50 GB', amount: 49.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'ic_200', name: '200 GB', amount: 169.99, currency: 'TRY', cycle: 'monthly' },
          { id: 'ic_2tb', name: '2 TB', amount: 549.99, currency: 'TRY', cycle: 'monthly', sharedDefault: 5 },
        ],
      },
      {
        id: 'svc_google_one',
        name: 'Google One',
        category: 'Bulut',
        color: '#1a73e8',
        short: 'G1',
        keywords: 'google one drive depolama bulut 100 gb',
        plans: [{ id: 'g1_100', name: 'Basic 100 GB', amount: 84.99, currency: 'TRY', cycle: 'monthly' }],
      },
      {
        id: 'svc_gamepass',
        name: 'Xbox Game Pass',
        category: 'Oyun',
        color: '#107c10',
        short: 'XB',
        keywords: 'xbox game pass oyun pc ultimate essential premium',
        plans: [
          { id: 'gp_ess', name: 'Essential', amount: 269, currency: 'TRY', cycle: 'monthly' },
          { id: 'gp_prem', name: 'Premium', amount: 409, currency: 'TRY', cycle: 'monthly' },
          { id: 'gp_pc', name: 'PC Game Pass', amount: 419, currency: 'TRY', cycle: 'monthly' },
          { id: 'gp_ult', name: 'Ultimate', amount: 529, currency: 'TRY', cycle: 'monthly' },
        ],
      },
      {
        id: 'svc_custom',
        name: 'Özel / Diğer Abonelik',
        category: 'Diğer',
        color: '#6366f1',
        short: '+',
        isCustom: true,
        keywords: 'özel diğer internet gsm telefon spor salonu kira aidat dergi',
        plans: [],
      },
    ],
  };

  let catalogData = FALLBACK_CATALOG;
  let catalogLoadedFromNetwork = false;
  let catalogFetchStarted = false;
  let lastMountContainer = null;

  // Sekme içi filtre & sıralama durumu
  const uiFilter = {
    status: 'all', // 'all' | 'active' | 'trial' | 'paused'
    facet: 'all', // 'all' | 'cat:<name>' | 'acc:<id>'
    sort: 'upcoming', // 'upcoming' | 'expensive' | 'alpha'
    catalogQuery: '',
  };

  function ensureCatalogLoaded() {
    if (catalogFetchStarted || typeof fetch !== 'function') return;
    if (location.protocol === 'file:') return;
    catalogFetchStarted = true;
    fetch('./data/subscription-catalog.json', { cache: 'no-cache' })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((json) => {
        if (json && Array.isArray(json.services) && json.services.length > 0) {
          catalogData = json;
          catalogLoadedFromNetwork = true;
          if (lastMountContainer && lastMountContainer.isConnected) {
            renderCatalogGridOnly(lastMountContainer);
          }
        }
      })
      .catch(() => {
        // Çevrimdışında yerleşik yedek katalog sorunsuz çalışır
      });
  }

  function formatCycleLabel(cycle) {
    if (cycle === 'yearly') return 'Yıllık';
    if (cycle === 'quarterly') return '3 Aylık';
    return 'Aylık';
  }

  function formatNativeShort(amount, currency) {
    const val = Number(amount) || 0;
    const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₺';
    const numStr = val.toLocaleString('tr-TR', {
      minimumFractionDigits: val % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
    return currency === 'TRY' ? `${numStr} ₺` : `${sym}${numStr}`;
  }

  function daysUntilIso(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
    const p = isoDate.split('-');
    const target = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.ceil((target - today) / 86400000);
  }

  function buildCatalogCardsHtml(state) {
    const { escapeHtml } = App.Utils;
    const q = (uiFilter.catalogQuery || '').trim().toLowerCase();
    const services = (catalogData && Array.isArray(catalogData.services) ? catalogData.services : []).filter((svc) => {
      if (!q) return true;
      const hay = `${svc.name} ${svc.category || ''} ${svc.keywords || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (services.length === 0) {
      return `<div class="hint-text" style="grid-column:1/-1; padding:14px 4px;">"${escapeHtml(uiFilter.catalogQuery)}" ile eşleşen servis bulunamadı. Özel Abonelik kartından kendin ekleyebilirsin.</div>`;
    }

    const subs = state.subscriptions || [];
    const addedSvcIds = new Set(subs.filter((s) => s.templateId).map((s) => s.templateId));

    return services
      .map((svc) => {
        const planCount = Array.isArray(svc.plans) ? svc.plans.length : 0;
        const isAdded = addedSvcIds.has(svc.id);
        const countBadge = svc.isCustom
          ? 'Özel şablon'
          : `${planCount} plan`;
        return `
          <button
            type="button"
            class="catalog-card catalog-card-btn ${svc.isCustom ? 'is-custom' : ''}"
            data-action="open-catalog-service"
            data-svc-id="${escapeHtml(svc.id)}"
          >
            <div class="catalog-card-top">
              <span class="sub-avatar sm" style="background:${escapeHtml(svc.color || '#6366f1')};">
                ${escapeHtml(svc.short || 'AB')}
              </span>
              <div style="min-width:0; flex:1; text-align:left;">
                <div class="catalog-name">${escapeHtml(svc.name)}</div>
                <div class="catalog-meta-row">
                  <span class="catalog-cat-tag">${escapeHtml(svc.category || 'Diğer')}</span>
                  <span class="catalog-plan-pill">${escapeHtml(countBadge)}</span>
                  ${isAdded ? '<span class="catalog-added-dot" title="Listende mevcut">✓</span>' : ''}
                </div>
              </div>
            </div>
          </button>
        `;
      })
      .join('');
  }

  function renderCatalogGridOnly(container) {
    const grid = container.querySelector('#sub-catalog-grid');
    if (!grid) return;
    const state = App.Store.getState();
    grid.innerHTML = buildCatalogCardsHtml(state);
    const noteEl = container.querySelector('#sub-catalog-note');
    if (noteEl && catalogData && catalogData.note) {
      noteEl.textContent = catalogData.note;
    }
    bindCatalogButtons(container);
  }

  function bindCatalogButtons(container) {
    container.querySelectorAll('[data-action="open-catalog-service"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const svcId = btn.dataset.svcId;
        const svc = (catalogData.services || []).find((x) => x.id === svcId);
        if (!svc || svc.isCustom) {
          openSubscriptionModal(null, null);
        } else {
          openSubscriptionModal(null, svc);
        }
      });
    });
  }

  function renderSubscriptionsView(container) {
    lastMountContainer = container;
    ensureCatalogLoaded();

    const snap = App.Hub ? App.Hub.getSnapshot() : { state: App.Store.getState(), priceHikes: null, subscriptionsSummary: null };
    const state = snap.state || App.Store.getState();
    const priceHikes = snap.priceHikes || { items: [], count: 0, totalMonthlyImpactTry: 0, bySubId: {} };
    const subSum = snap.subscriptionsSummary || {
      monthlyLoadTry: App.Store.getActiveSubscriptionsTry(),
      yearlyTotalTry: App.Store.getActiveSubscriptionsTry() * 12,
      remainingThisMonthTry: 0,
      nextRenewal: null,
      activeCount: 0,
      trialCount: 0,
      pausedCount: 0,
      totalCount: (state.subscriptions || []).length,
      categoryBreakdown: [],
    };

    const { escapeHtml, formatMoney, getPaydayCountdown } = App.Utils;
    const { renderIcon } = App.Icons;
    const accounts = state.accounts || [];
    const accountById = {};
    accounts.forEach((a) => {
      accountById[a.id] = a;
    });

    const nowDt = new Date();
    const curPeriodKey = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}`;

    const enrichedSubs = (state.subscriptions || []).map((s) => {
      const status = s.status || (s.active === false ? 'paused' : 'active');
      const renewalInfo = getPaydayCountdown(s.renewalDay || 1);
      const totalCycleTry = App.Store.getSubscriptionCycleTotalTry
        ? App.Store.getSubscriptionCycleTotalTry(s, state)
        : Number(s.amountTry) || 0;
      const myCycleTry = App.Store.getSubscriptionMyCycleTry
        ? App.Store.getSubscriptionMyCycleTry(s, state)
        : totalCycleTry;
      const monthlyTry = App.Store.getSubscriptionMonthlyTry
        ? App.Store.getSubscriptionMonthlyTry(s, state)
        : s.billingCycle === 'yearly'
        ? myCycleTry / 12
        : s.billingCycle === 'quarterly'
        ? myCycleTry / 3
        : myCycleTry;
      const trialDaysLeft = status === 'trial' ? daysUntilIso(s.trialEndDate) : null;
      const sortDays = status === 'trial' && trialDaysLeft != null ? trialDaysLeft : renewalInfo.daysLeft;
      return {
        ...s,
        status,
        renewalInfo,
        totalCycleTry,
        myCycleTry,
        monthlyTry,
        trialDaysLeft,
        sortDays,
      };
    });

    // Filtreleme
    const filteredSubs = enrichedSubs.filter((s) => {
      if (uiFilter.status !== 'all' && s.status !== uiFilter.status) return false;
      if (uiFilter.facet.startsWith('cat:')) {
        const targetCat = uiFilter.facet.slice(4);
        if ((s.serviceCategory || 'Diğer') !== targetCat) return false;
      } else if (uiFilter.facet.startsWith('acc:')) {
        const targetAcc = uiFilter.facet.slice(4);
        if ((s.accountId || '') !== targetAcc) return false;
      }
      return true;
    });

    // Sıralama
    filteredSubs.sort((a, b) => {
      if (uiFilter.sort === 'expensive') {
        return b.monthlyTry - a.monthlyTry || b.myCycleTry - a.myCycleTry;
      }
      if (uiFilter.sort === 'alpha') {
        return a.name.localeCompare(b.name, 'tr');
      }
      // Yaklaşan ödeme (aktif & deneme üstte, duraklatılan altta)
      const rank = (st) => (st === 'paused' ? 2 : st === 'trial' ? 0 : 1);
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      return a.sortDays - b.sortDays;
    });

    // Kategori dağılım çubuğu
    const catBarHtml =
      subSum.categoryBreakdown && subSum.categoryBreakdown.length > 0
        ? `<div class="sub-cat-dist-card">
            <div class="sub-cat-dist-head">
              <span>Kategori Dağılımı (Aylık Normalize)</span>
              <span class="hint-text">${subSum.activeCount} aktif abonelik</span>
            </div>
            <div class="sub-cat-bar" role="img" aria-label="Abonelik kategori dağılımı">
              ${subSum.categoryBreakdown
                .map(
                  (c) =>
                    `<div class="sub-cat-seg" style="width:${Math.max(4, c.pct)}%; background:${escapeHtml(c.color)};" title="${escapeHtml(c.name)}: ${formatMoney(c.amountTry, state)} (%${c.pct})"></div>`
                )
                .join('')}
            </div>
            <div class="sub-cat-legend">
              ${subSum.categoryBreakdown
                .map(
                  (c) =>
                    `<span class="sub-cat-leg-item"><i style="background:${escapeHtml(c.color)};"></i>${escapeHtml(c.name)} <strong>%${c.pct}</strong></span>`
                )
                .join('')}
            </div>
          </div>`
        : '';

    // Kategori / Kart filtre seçenekleri
    const usedCats = Array.from(new Set(enrichedSubs.map((s) => s.serviceCategory || 'Diğer')));
    const usedAccIds = Array.from(new Set(enrichedSubs.filter((s) => s.accountId && accountById[s.accountId]).map((s) => s.accountId)));
    const facetOptionsHtml = `
      <option value="all" ${uiFilter.facet === 'all' ? 'selected' : ''}>Tüm Kategoriler / Kartlar</option>
      ${
        usedCats.length > 0
          ? `<optgroup label="Kategori">
              ${usedCats.map((c) => `<option value="cat:${escapeHtml(c)}" ${uiFilter.facet === 'cat:' + c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </optgroup>`
          : ''
      }
      ${
        usedAccIds.length > 0
          ? `<optgroup label="Bağlı Kart / Hesap">
              ${usedAccIds.map((id) => `<option value="acc:${escapeHtml(id)}" ${uiFilter.facet === 'acc:' + id ? 'selected' : ''}>💳 ${escapeHtml(accountById[id].name)}</option>`).join('')}
            </optgroup>`
          : ''
      }
    `;

    // Liste HTML
    const monthNamesShort = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
    const subsListHtml =
      enrichedSubs.length === 0
        ? App.UI.renderEmptyState({
            iconName: 'repeat',
            title: 'Henüz kayıtlı aboneliğin yok',
            desc: 'Aşağıdaki güncel katalogdan servis seçip planını belirleyebilir veya özel abonelik ekleyebilirsin.',
            actionId: 'empty-add-sub-btn',
            actionLabel: '+ Özel Abonelik Ekle',
            actionClass: 'btn-primary',
          })
        : filteredSubs.length === 0
        ? `<div class="hint-text" style="padding:18px 8px; text-align:center;">Seçili filtreye uygun abonelik bulunamadı.</div>`
        : `<div class="list-stack">
            ${filteredSubs
              .map((sub) => {
                const isPaused = sub.status === 'paused';
                const isTrial = sub.status === 'trial';
                const isYearly = sub.billingCycle === 'yearly';
                const isQuarterly = sub.billingCycle === 'quarterly';
                const isForeign = sub.nativeCurrency === 'USD' || sub.nativeCurrency === 'EUR';
                const isShared = Boolean(sub.shared && sub.shared.enabled);
                const alreadyBooked = sub.lastPaidPeriodKey === curPeriodKey;

                let statusBadge = '';
                if (isPaused) {
                  statusBadge = '<span class="sub-badge muted">Duraklatıldı</span>';
                } else if (isTrial) {
                  const td = sub.trialDaysLeft;
                  const trialTxt =
                    td == null
                      ? 'Deneme Süresi'
                      : td <= 0
                      ? '⚠️ Deneme bugün bitiyor!'
                      : td <= 3
                      ? `⚠️ Deneme bitimine ${td} gün`
                      : `⏳ Deneme · ${td} gün kaldı`;
                  statusBadge = `<span class="sub-badge ${td != null && td <= 3 ? 'urgent' : 'trial'}">${escapeHtml(trialTxt)}</span>`;
                } else {
                  const days = sub.renewalInfo.daysLeft;
                  statusBadge =
                    days === 0
                      ? '<span class="sub-badge urgent">Bugün yenileniyor</span>'
                      : days <= 5
                      ? `<span class="sub-badge soon">${days} gün kaldı</span>`
                      : `<span class="sub-badge">${days} gün kaldı</span>`;
                }

                const dateBadgeLabel = isYearly
                  ? `Yıllık · ${sub.renewalDay} ${monthNamesShort[(sub.renewalMonth || 1) - 1] || 'Oca'}`
                  : isQuarterly
                  ? `3 Aylık · Ayın ${sub.renewalDay}'i`
                  : `Ayın ${sub.renewalDay}'i`;

                const linkedAcc = sub.accountId ? accountById[sub.accountId] : null;
                const payMethodLabel = linkedAcc
                  ? `💳 ${linkedAcc.name}`
                  : sub.paymentLabel
                  ? `💳 ${sub.paymentLabel}`
                  : '';

                const hikeInfo = priceHikes.bySubId ? priceHikes.bySubId[sub.id] : null;
                const hikeBadgeHtml = hikeInfo
                  ? `<span class="price-hike-badge" title="Önceki tutara göre artış">📈 +%${hikeInfo.pct} zam (${formatMoney(hikeInfo.previousAmountTry, state)} → ${formatMoney(hikeInfo.currentAmountTry, state)})</span>`
                  : '';

                const metaParts = [];
                if (sub.serviceCategory) metaParts.push(sub.serviceCategory);
                if (isForeign) {
                  metaParts.push(`${formatNativeShort(sub.nativeAmount, sub.nativeCurrency)} (canlı kur)`);
                }
                if (isYearly || isQuarterly) {
                  metaParts.push(`Aylık karşılığı: ${formatMoney(sub.monthlyTry, state)}`);
                } else if (!isTrial) {
                  metaParts.push(sub.renewalInfo.dateLabel);
                }

                const remainderTry = isShared ? Math.max(0, sub.totalCycleTry - sub.myCycleTry) : 0;
                const sharedLineHtml = isShared
                  ? `<div class="sub-shared-line">
                      <span>👥 Ortak Paket (${sub.shared.peopleCount} kişi) · Kendi payın: <strong>${formatMoney(sub.myCycleTry, state)}</strong> / Toplam ${formatMoney(sub.totalCycleTry, state)}</span>
                      ${
                        remainderTry > 0
                          ? `<button type="button" class="chip-link-btn" data-action="sub-to-receivable" data-id="${sub.id}" title="Kalan ${formatMoney(remainderTry, state)} payı Alacaklarım listesine ekle">+ Alacağa Aktar (${formatMoney(remainderTry, state)})</button>`
                          : ''
                      }
                    </div>`
                  : '';

                return `
                  <div class="list-item sub-pro-item ${isPaused ? 'sub-inactive' : ''}">
                    <div class="list-item-left" style="align-items:flex-start;">
                      <span class="sub-avatar" style="background:${escapeHtml(sub.color || '#6366f1')};">
                        ${escapeHtml(sub.short || 'AB')}
                      </span>
                      <div style="min-width:0; flex:1;">
                        <div class="item-title" style="flex-wrap:wrap; gap:6px;">
                          <span>${escapeHtml(sub.name)}</span>
                          ${sub.planName ? `<span class="sub-plan-chip">${escapeHtml(sub.planName)}</span>` : ''}
                          <span class="row-date-badge">${escapeHtml(dateBadgeLabel)}</span>
                          ${statusBadge}
                          ${payMethodLabel ? `<span class="sub-card-tag">${escapeHtml(payMethodLabel)}</span>` : ''}
                          ${hikeBadgeHtml}
                        </div>
                        <div class="item-meta">
                          ${escapeHtml(metaParts.join(' · '))}
                        </div>
                        ${sharedLineHtml}
                      </div>
                    </div>

                    <div class="sub-pro-right">
                      <div class="sub-amount-col">
                        <span class="item-amount ${isPaused ? '' : 'expense'}">
                          ${formatMoney(sub.myCycleTry, state)}
                        </span>
                        <span class="sub-cycle-mini">/${isYearly ? 'yıl' : isQuarterly ? '3 ay' : 'ay'}${isShared ? ' (payın)' : ''}</span>
                      </div>

                      <div class="sub-action-bar">
                        ${
                          !isPaused && !isTrial
                            ? `<button
                                type="button"
                                class="status-toggle-pill sm ${alreadyBooked ? 'received' : 'expected'}"
                                data-action="pay-sub-expense"
                                data-id="${sub.id}"
                                title="${alreadyBooked ? 'Bu dönem gidere işlendi' : 'Ödendi olarak işaretle ve Giderlere işle'}"
                              >
                                ${alreadyBooked ? '✓ Gidere İşlendi' : '✓ Ödendi / İşle'}
                              </button>`
                            : ''
                        }
                        <button type="button" class="btn-icon-sm" data-action="price-update-sub" data-id="${sub.id}" title="Fiyat Güncelle / Zam Geçmişi">
                          📈
                        </button>
                        <button type="button" class="btn-icon-sm" data-action="edit-sub" data-id="${sub.id}" title="Düzenle">
                          ${renderIcon('edit', 15)}
                        </button>
                        <button type="button" class="btn-icon-sm danger" data-action="delete-sub" data-id="${sub.id}" title="Sil">
                          ${renderIcon('trash', 15)}
                        </button>
                      </div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    const nextR = subSum.nextRenewal;
    const nextRenewalMain = nextR ? nextR.name : 'Yok';
    const nextRenewalSub = nextR
      ? nextR.isTrial
        ? nextR.daysLeft <= 0
          ? 'Deneme bugün bitiyor!'
          : `Deneme bitimine ${nextR.daysLeft} gün`
        : nextR.daysLeft === 0
        ? `Bugün (${formatMoney(nextR.amountTry, state)})`
        : `${nextR.daysLeft} gün kaldı · ${nextR.dateLabel}`
      : 'Aktif abonelik ekleyin';

    container.innerHTML = `
      <div class="kpi-grid sub-kpi-grid-4">
        <div class="kpi-card highlight">
          <div class="kpi-label">Gerçek Aylık Yük</div>
          <div class="kpi-value">${formatMoney(subSum.monthlyLoadTry, state)}</div>
          <div class="kpi-meta">${subSum.activeCount} aktif · ${subSum.trialCount} deneme · ${subSum.pausedCount} duraklatıldı</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Yıllık Toplam Maliyet</div>
          <div class="kpi-value">${formatMoney(subSum.yearlyTotalTry, state)}</div>
          <div class="kpi-meta">Döviz & ortak pay dahil normalize</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Bu Ay Kalan Çekim</div>
          <div class="kpi-value">${formatMoney(subSum.remainingThisMonthTry, state)}</div>
          <div class="kpi-meta">Ödenmemiş aktif çekimler</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">En Yakın Ödeme</div>
          <div class="kpi-value" style="font-size:1.08rem;">${escapeHtml(nextRenewalMain)}</div>
          <div class="kpi-meta">${escapeHtml(nextRenewalSub)}</div>
        </div>
      </div>

      ${catBarHtml}

      <section class="card">
        <div class="card-header" style="flex-wrap:wrap; gap:10px;">
          <div>
            <h2 class="card-title">${renderIcon('repeat', 18)} Aboneliklerim</h2>
            <p class="card-subtitle">Aktif abonelikler kendi payın üzerinden bütçe ve nakit akışına yansır.</p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" id="sub-export-ics-btn" class="btn btn-secondary btn-sm" title="Yenileme ve deneme bitişinden 1 gün önce hatırlatmalı takvim">
              📅 .ics Takvim İndir
            </button>
            <button type="button" id="add-custom-sub-btn" class="btn btn-primary btn-sm">
              ${renderIcon('plus', 15)} Özel Abonelik Ekle
            </button>
          </div>
        </div>

        ${(function () {
          const allHikes = Array.isArray(priceHikes.items) ? priceHikes.items : [];
          const subHikes = allHikes.filter((h) => h.kind === 'subscription');
          const expHikes = allHikes.filter((h) => h.kind === 'expense');
          if (subHikes.length === 0) return '';
          const subImpact = subHikes.reduce((s, h) => s + (Number(h.monthlyImpactTry) || 0), 0);
          const expImpact = expHikes.reduce((s, h) => s + (Number(h.monthlyImpactTry) || 0), 0);
          const extraExpNote =
            expHikes.length > 0
              ? ` · Giderlerde ayrıca ${expHikes.length} kalemde +${formatMoney(expImpact, state)}`
              : '';
          return `<div class="price-hike-summary-strip">
            <span>📈 Aboneliklerde <strong>${subHikes.length} kalemde</strong> zam yakalandı · Aylık etki: <strong>+${formatMoney(subImpact, state)}</strong>${extraExpNote}</span>
          </div>`;
        })()}

        ${
          enrichedSubs.length > 0
            ? `<div class="sub-filter-toolbar">
                <div class="sub-status-pills" role="group" aria-label="Durum filtresi">
                  ${[
                    { id: 'all', label: `Tümü (${enrichedSubs.length})` },
                    { id: 'active', label: `Aktif (${subSum.activeCount})` },
                    { id: 'trial', label: `Deneme (${subSum.trialCount})` },
                    { id: 'paused', label: `Duraklatıldı (${subSum.pausedCount})` },
                  ]
                    .map(
                      (st) =>
                        `<button type="button" class="chip ${uiFilter.status === st.id ? 'active' : ''}" data-sub-status="${st.id}">${st.label}</button>`
                    )
                    .join('')}
                </div>
                <div class="sub-filter-selects">
                  <select id="sub-facet-filter" class="select select-sm" aria-label="Kategori veya kart filtresi">
                    ${facetOptionsHtml}
                  </select>
                  <select id="sub-sort-select" class="select select-sm" aria-label="Sıralama">
                    <option value="upcoming" ${uiFilter.sort === 'upcoming' ? 'selected' : ''}>Sırala: Yaklaşan Ödeme</option>
                    <option value="expensive" ${uiFilter.sort === 'expensive' ? 'selected' : ''}>Sırala: En Pahalı</option>
                    <option value="alpha" ${uiFilter.sort === 'alpha' ? 'selected' : ''}>Sırala: Alfabetik</option>
                  </select>
                </div>
              </div>`
            : ''
        }

        ${subsListHtml}
      </section>

      <section class="card">
        <div class="card-header" style="flex-wrap:wrap; gap:10px; align-items:center;">
          <div>
            <h2 class="card-title">Popüler Abonelik Kataloğu</h2>
            <p class="card-subtitle" id="sub-catalog-note">
              ${escapeHtml((catalogData && catalogData.note) || 'Referans TR fiyatları · Aralık 2026 (düzenlenebilir)')}
            </p>
          </div>
          <div class="sub-catalog-search-wrap">
            <input
              id="sub-catalog-search"
              type="search"
              class="input input-sm"
              placeholder="Servis ara (YouTube, Gemini, ChatGPT...)"
              value="${escapeHtml(uiFilter.catalogQuery)}"
              aria-label="Katalogda servis ara"
            />
          </div>
        </div>
        <div class="catalog-grid sub-catalog-pro-grid" id="sub-catalog-grid">
          ${buildCatalogCardsHtml(state)}
        </div>
      </section>
    `;

    // Olaylar
    container.querySelector('#add-custom-sub-btn').addEventListener('click', () => {
      openSubscriptionModal(null, null);
    });
    const emptySubBtn = container.querySelector('#empty-add-sub-btn');
    if (emptySubBtn) {
      emptySubBtn.addEventListener('click', () => openSubscriptionModal(null, null));
    }

    const icsBtn = container.querySelector('#sub-export-ics-btn');
    if (icsBtn) {
      icsBtn.addEventListener('click', () => {
        if (!App.CalendarExport || !App.CalendarExport.exportSubscriptionsIcs) {
          App.UI.showToast('Takvim dışa aktarma modülü yüklenemedi.');
          return;
        }
        const res = App.CalendarExport.exportSubscriptionsIcs();
        if (res && res.ok) {
          App.UI.showToast(`📅 ${res.count} abonelik hatırlatması (.ics) indirildi.`);
        } else {
          App.UI.showToast((res && res.error) || 'Takvime aktarılacak abonelik bulunamadı.');
        }
      });
    }

    // Durum filtre çipleri
    container.querySelectorAll('[data-sub-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiFilter.status = btn.dataset.subStatus;
        renderSubscriptionsView(container);
      });
    });

    const facetSel = container.querySelector('#sub-facet-filter');
    if (facetSel) {
      facetSel.addEventListener('change', () => {
        uiFilter.facet = facetSel.value;
        renderSubscriptionsView(container);
      });
    }

    const sortSel = container.querySelector('#sub-sort-select');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        uiFilter.sort = sortSel.value;
        renderSubscriptionsView(container);
      });
    }

    // Katalog arama (tam sayfa yenilemeden sadece ızgarayı günceller)
    const searchInp = container.querySelector('#sub-catalog-search');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        uiFilter.catalogQuery = searchInp.value;
        renderCatalogGridOnly(container);
      });
    }

    bindCatalogButtons(container);

    // Ödendi / Gidere İşle
    container.querySelectorAll('[data-action="pay-sub-expense"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = App.Store.markSubscriptionPaidToExpense(btn.dataset.id);
        if (res && res.ok) {
          App.UI.showToast(`✓ Ödendi ve giderlere işlendi (${formatMoney(res.amountTry, App.Store.getState())}).`);
        } else if (res && res.duplicate) {
          App.UI.showToast('Bu abonelik bu dönem zaten giderlere işlendi.');
        } else {
          App.UI.showToast((res && res.error) || 'İşlem tamamlanamadı.');
        }
      });
    });

    // Ortak paketten kalan payı Alacaklara aktar
    container.querySelectorAll('[data-action="sub-to-receivable"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = enrichedSubs.find((s) => s.id === btn.dataset.id);
        if (!sub) return;
        const remainderTry = Math.max(0, sub.totalCycleTry - sub.myCycleTry);
        if (!(remainderTry > 0)) return;
        if (App.Store.addReceivable) {
          App.Store.addReceivable({
            title: `${sub.name} ortak paket payı`,
            amountTry: remainderTry,
            expectedDate: '',
            note: `${sub.shared.peopleCount} kişilik ortak abonelik kalan payı`,
          });
          App.UI.showToast(`Alacaklarım'a eklendi: ${formatMoney(remainderTry, state)}`);
        }
      });
    });

    // Fiyat Güncelle / Zam Geçmişi
    container.querySelectorAll('[data-action="price-update-sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = (state.subscriptions || []).find((s) => s.id === btn.dataset.id);
        if (sub) openPriceUpdateModal(sub);
      });
    });

    // Düzenle
    container.querySelectorAll('[data-action="edit-sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = (state.subscriptions || []).find((s) => s.id === btn.dataset.id);
        if (sub) openSubscriptionModal(sub, null);
      });
    });

    // Sil + 5 sn Geri Al
    container.querySelectorAll('[data-action="delete-sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteSubscription(btn.dataset.id);
        if (!removed) return;
        App.UI.showToast('Abonelik silindi.', {
          actionLabel: 'Geri Al',
          duration: 5000,
          onAction: () => {
            App.Store.restoreSubscription(removed.item, removed.index);
            App.UI.showToast('Abonelik geri yüklendi.');
          },
        });
      });
    });
  }

  function openPriceUpdateModal(sub) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const curNativeCurr = sub.nativeCurrency || 'TRY';
    const curNativeAmt = sub.nativeAmount != null ? Number(sub.nativeAmount) : Number(sub.amountTry) || 0;
    const curTotalTry = App.Store.getSubscriptionCycleTotalTry
      ? App.Store.getSubscriptionCycleTotalTry(sub, state)
      : Number(sub.amountTry) || 0;

    const history = Array.isArray(sub.priceHistory) ? sub.priceHistory.slice().reverse() : [];
    const historyHtml =
      history.length > 0
        ? `<div class="sub-price-history-box">
            <div class="hint-text" style="font-weight:600; margin-bottom:6px;">Önceki Fiyat Geçmişi</div>
            ${history
              .slice(0, 5)
              .map((h) => {
                const dStr = h.changedAt ? new Date(h.changedAt).toLocaleDateString('tr-TR') : '';
                return `<div class="sub-price-hist-row">
                  <span>${escapeHtml(dStr)}</span>
                  <strong>${formatNativeShort(h.nativeAmount, h.nativeCurrency)} (${formatMoney(h.amountTry, state)})</strong>
                </div>`;
              })
              .join('')}
          </div>`
        : '';

    const html = `
      <form id="sub-price-form" class="form-grid" style="gap:10px;">
        <div class="hint-text" style="margin:0;">
          Mevcut tutar: <strong>${formatNativeShort(curNativeAmt, curNativeCurr)}</strong> (${formatMoney(curTotalTry, state)} / ${formatCycleLabel(sub.billingCycle).toLowerCase()})
        </div>
        <div class="form-grid cols-2">
          <div class="field">
            <label for="spu-amount">Yeni Tutar</label>
            <input id="spu-amount" class="input" type="number" min="0" step="any" required value="${curNativeAmt}" />
          </div>
          <div class="field">
            <label for="spu-currency">Para Birimi</label>
            <select id="spu-currency" class="select">
              <option value="TRY" ${curNativeCurr === 'TRY' ? 'selected' : ''}>₺ TRY</option>
              <option value="USD" ${curNativeCurr === 'USD' ? 'selected' : ''}>$ USD</option>
              <option value="EUR" ${curNativeCurr === 'EUR' ? 'selected' : ''}>€ EUR</option>
            </select>
          </div>
        </div>
        <div id="spu-diff-preview" class="sub-live-preview"></div>
        ${historyHtml}
        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="spu-cancel" class="btn btn-secondary">Vazgeç</button>
          <button type="submit" class="btn btn-primary">Fiyatı Güncelle</button>
        </div>
      </form>
    `;

    App.UI.openModal(`📈 Fiyat Güncelle — ${sub.name}`, html, (root, close) => {
      const amtInp = root.querySelector('#spu-amount');
      const curSel = root.querySelector('#spu-currency');
      const prevBox = root.querySelector('#spu-diff-preview');

      function updatePreview() {
        const v = parseFloat(amtInp.value);
        const c = curSel.value;
        if (!(v >= 0)) {
          prevBox.textContent = '';
          return;
        }
        const nextTry = c === 'TRY' ? v : App.Utils.toTry(v, c, state.rates);
        const diff = nextTry - curTotalTry;
        const pct = curTotalTry > 0 ? Math.round((diff / curTotalTry) * 100) : 0;
        const fxNote = c !== 'TRY' ? `Canlı kur karşılığı: ${formatMoney(nextTry, state)} · ` : '';
        if (Math.abs(diff) < 0.5) {
          prevBox.textContent = `${fxNote}Tutar değişmedi.`;
        } else if (diff > 0) {
          prevBox.innerHTML = `${fxNote}<span style="color:var(--danger); font-weight:700;">📈 +%${pct} artış (+${formatMoney(diff, state)})</span>`;
        } else {
          prevBox.innerHTML = `${fxNote}<span style="color:var(--success); font-weight:700;">📉 %${Math.abs(pct)} indirim (${formatMoney(diff, state)})</span>`;
        }
      }

      amtInp.addEventListener('input', updatePreview);
      curSel.addEventListener('change', updatePreview);
      updatePreview();

      root.querySelector('#spu-cancel').addEventListener('click', close);
      root.querySelector('#sub-price-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = parseFloat(amtInp.value);
        const c = curSel.value;
        if (!(v >= 0)) return;
        const nextTry = c === 'TRY' ? v : App.Utils.toTry(v, c, state.rates);
        App.Store.updateSubscription(sub.id, {
          nativeAmount: v,
          nativeCurrency: c,
          amountTry: nextTry,
        });
        close();
        App.UI.showToast('Abonelik fiyatı güncellendi.');
      });
    });
  }

  function openSubscriptionModal(existingSub, catalogService) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const isEdit = Boolean(existingSub);
    const hasPlans = Boolean(catalogService && Array.isArray(catalogService.plans) && catalogService.plans.length > 0);
    const defaultPlan = hasPlans ? catalogService.plans[0] : null;

    let selectedColor = existingSub
      ? existingSub.color
      : catalogService
      ? catalogService.color
      : '#6366f1';
    let selectedPlanId = defaultPlan ? defaultPlan.id : '';

    const initName = existingSub ? existingSub.name : catalogService ? catalogService.name : '';
    const initPlanName = existingSub ? existingSub.planName || '' : defaultPlan ? defaultPlan.name : '';
    const initCat = existingSub
      ? existingSub.serviceCategory || 'Diğer'
      : catalogService
      ? catalogService.category || 'Diğer'
      : 'Diğer';
    const initCycle = existingSub
      ? existingSub.billingCycle || 'monthly'
      : defaultPlan
      ? defaultPlan.cycle || 'monthly'
      : 'monthly';
    const initCurr = existingSub
      ? existingSub.nativeCurrency || 'TRY'
      : defaultPlan
      ? defaultPlan.currency || 'TRY'
      : 'TRY';
    const initAmt = existingSub
      ? existingSub.nativeAmount != null
        ? Number(existingSub.nativeAmount)
        : Number(existingSub.amountTry) || ''
      : defaultPlan
      ? defaultPlan.amount
      : '';
    const initStatus = existingSub ? existingSub.status || (existingSub.active === false ? 'paused' : 'active') : 'active';
    const initTrialEnd = existingSub && existingSub.trialEndDate ? existingSub.trialEndDate : '';
    const initDay = existingSub ? existingSub.renewalDay : new Date().getDate();
    const initMonth = existingSub && existingSub.renewalMonth ? existingSub.renewalMonth : new Date().getMonth() + 1;
    const initAccId = existingSub && existingSub.accountId ? existingSub.accountId : '';
    const initPayLabel = existingSub && existingSub.paymentLabel ? existingSub.paymentLabel : '';
    const initShared = existingSub && existingSub.shared ? existingSub.shared : { enabled: false, peopleCount: 2, myShareTry: null };

    const monthNames = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const monthOptions = monthNames
      .map((m, idx) => `<option value="${idx + 1}" ${initMonth === idx + 1 ? 'selected' : ''}>${m}</option>`)
      .join('');

    let dayOptions = '';
    for (let d = 1; d <= 31; d++) {
      dayOptions += `<option value="${d}" ${initDay === d ? 'selected' : ''}>Ayın ${d}. günü</option>`;
    }

    const catOptions = SERVICE_CATEGORIES.map(
      (c) => `<option value="${escapeHtml(c)}" ${initCat === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
    ).join('');

    const accounts = state.accounts || [];
    const accOptions =
      `<option value="">Belirtilmedi</option>` +
      accounts
        .map(
          (a) =>
            `<option value="${escapeHtml(a.id)}" ${initAccId === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`
        )
        .join('');

    const planChipsHtml = hasPlans
      ? `<div class="field">
          <label>Plan Seçin <span class="hint-text" style="font-weight:400;">(referans tutar otomatik dolar, düzenlenebilir)</span></label>
          <div class="sub-plan-picker" id="sub-plan-picker">
            ${catalogService.plans
              .map(
                (p) => `
              <button
                type="button"
                class="sub-plan-pill-btn ${p.id === selectedPlanId ? 'active' : ''}"
                data-plan-id="${escapeHtml(p.id)}"
              >
                <span class="sub-plan-pill-name">${escapeHtml(p.name)}</span>
                <span class="sub-plan-pill-price">${escapeHtml(formatNativeShort(p.amount, p.currency))}/${p.cycle === 'yearly' ? 'yıl' : p.cycle === 'quarterly' ? '3ay' : 'ay'}</span>
              </button>
            `
              )
              .join('')}
          </div>
        </div>`
      : '';

    const swatchesHtml = App.Defaults.CATEGORY_COLORS.map(
      (color) => `
        <button
          type="button"
          class="swatch-btn ${color === selectedColor ? 'selected' : ''}"
          style="background:${color};"
          data-color="${color}"
          aria-label="Renk seç"
        ></button>
      `
    ).join('');

    const html = `
      <form id="sub-form" class="form-grid" style="gap:10px;">
        ${planChipsHtml}

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-name">Servis / Abonelik Adı</label>
            <input id="sub-name" class="input" type="text" placeholder="Örn: YouTube, İnternet, Spor" required value="${escapeHtml(initName)}" />
          </div>
          <div class="field">
            <label for="sub-plan-name">Plan Adı (Opsiyonel)</label>
            <input id="sub-plan-name" class="input" type="text" placeholder="Örn: Bireysel, Aile, Plus" value="${escapeHtml(initPlanName)}" />
          </div>
        </div>

        <div class="form-grid cols-3-sub">
          <div class="field">
            <label for="sub-amount">Tutar</label>
            <input id="sub-amount" class="input" type="number" min="0" step="any" placeholder="Örn: 119.99" required value="${initAmt}" />
          </div>
          <div class="field">
            <label for="sub-currency">Para Birimi</label>
            <select id="sub-currency" class="select">
              <option value="TRY" ${initCurr === 'TRY' ? 'selected' : ''}>₺ TRY</option>
              <option value="USD" ${initCurr === 'USD' ? 'selected' : ''}>$ USD</option>
              <option value="EUR" ${initCurr === 'EUR' ? 'selected' : ''}>€ EUR</option>
            </select>
          </div>
          <div class="field">
            <label for="sub-cycle">Döngü</label>
            <select id="sub-cycle" class="select">
              <option value="monthly" ${initCycle === 'monthly' ? 'selected' : ''}>Aylık</option>
              <option value="quarterly" ${initCycle === 'quarterly' ? 'selected' : ''}>3 Aylık</option>
              <option value="yearly" ${initCycle === 'yearly' ? 'selected' : ''}>Yıllık</option>
            </select>
          </div>
        </div>

        <div id="sub-fx-live-box" class="sub-live-preview" style="display:none;"></div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-status">Durum</label>
            <select id="sub-status" class="select">
              <option value="active" ${initStatus === 'active' ? 'selected' : ''}>Aktif</option>
              <option value="trial" ${initStatus === 'trial' ? 'selected' : ''}>Deneme Süresi</option>
              <option value="paused" ${initStatus === 'paused' ? 'selected' : ''}>Duraklatıldı</option>
            </select>
          </div>
          <div class="field">
            <label for="sub-category">Kategori</label>
            <select id="sub-category" class="select">${catOptions}</select>
          </div>
        </div>

        <div class="field" id="sub-trial-wrap" style="${initStatus === 'trial' ? '' : 'display:none;'}">
          <label for="sub-trial-end">Deneme Bitiş Tarihi (1 gün önce hatırlatılır)</label>
          <input id="sub-trial-end" class="input" type="date" value="${escapeHtml(initTrialEnd)}" />
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-day">Yenileme Günü</label>
            <select id="sub-day" class="select">${dayOptions}</select>
          </div>
          <div class="field" id="sub-month-wrap" style="${initCycle === 'monthly' ? 'display:none;' : ''}">
            <label for="sub-month">Yenileme Ayı</label>
            <select id="sub-month" class="select">${monthOptions}</select>
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-account">Bağlı Kart / Hesap</label>
            <select id="sub-account" class="select">${accOptions}</select>
          </div>
          <div class="field">
            <label for="sub-pay-label">Ödeme Etiketi (Opsiyonel)</label>
            <input id="sub-pay-label" class="input" type="text" placeholder="Örn: Sanal Kart, Apple Pay" value="${escapeHtml(initPayLabel)}" />
          </div>
        </div>

        <div class="sub-shared-box">
          <label class="sub-shared-toggle">
            <input type="checkbox" id="sub-shared-chk" ${initShared.enabled ? 'checked' : ''} />
            <span>👥 Ortak / Aile Paketi (bütçeye yalnızca kendi payın yansır)</span>
          </label>
          <div id="sub-shared-fields" class="form-grid cols-2" style="margin-top:8px; ${initShared.enabled ? '' : 'display:none;'}">
            <div class="field">
              <label for="sub-shared-people">Kişi Sayısı</label>
              <input id="sub-shared-people" class="input" type="number" min="2" max="20" value="${initShared.peopleCount || 2}" />
            </div>
            <div class="field">
              <label for="sub-shared-my">Kendi Payın (₺ · boş = eşit böl)</label>
              <input id="sub-shared-my" class="input" type="number" min="0" step="any" placeholder="Otomatik eşit pay" value="${initShared.myShareTry != null ? initShared.myShareTry : ''}" />
            </div>
            <div id="sub-shared-preview" class="hint-text" style="grid-column:1/-1;"></div>
          </div>
        </div>

        <div class="field">
          <label>Renk</label>
          <div class="swatch-grid" id="sub-color-grid">${swatchesHtml}</div>
        </div>

        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="sub-cancel-btn" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Güncelle' : 'Abonelik Ekle'}</button>
        </div>
      </form>
    `;

    const modalTitle = isEdit
      ? 'Aboneliği Düzenle'
      : catalogService
      ? `${catalogService.name} — Plan Seç & Ekle`
      : 'Özel Abonelik Ekle';

    App.UI.openModal(
      modalTitle,
      html,
      (root, close) => {
        const nameInp = root.querySelector('#sub-name');
        const planNameInp = root.querySelector('#sub-plan-name');
        const amtInp = root.querySelector('#sub-amount');
        const curSel = root.querySelector('#sub-currency');
        const cycleSel = root.querySelector('#sub-cycle');
        const statusSel = root.querySelector('#sub-status');
        const trialWrap = root.querySelector('#sub-trial-wrap');
        const monthWrap = root.querySelector('#sub-month-wrap');
        const fxBox = root.querySelector('#sub-fx-live-box');
        const sharedChk = root.querySelector('#sub-shared-chk');
        const sharedFields = root.querySelector('#sub-shared-fields');
        const sharedPeople = root.querySelector('#sub-shared-people');
        const sharedMy = root.querySelector('#sub-shared-my');
        const sharedPrev = root.querySelector('#sub-shared-preview');

        function refreshLiveHints() {
          const raw = parseFloat(amtInp.value);
          const cur = curSel.value;
          const totalTry = raw > 0 ? (cur === 'TRY' ? raw : App.Utils.toTry(raw, cur, state.rates)) : 0;

          if ((cur === 'USD' || cur === 'EUR') && raw > 0) {
            const rateVal = state.rates && state.rates[cur] ? Number(state.rates[cur]) : 0;
            fxBox.style.display = '';
            fxBox.innerHTML = `💱 Canlı kur karşılığı: <strong>${formatMoney(totalTry, state)}</strong> <span class="hint-text">(1 ${cur} = ${rateVal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺)</span>`;
          } else {
            fxBox.style.display = 'none';
          }

          if (sharedChk.checked && totalTry > 0) {
            const ppl = Math.max(2, parseInt(sharedPeople.value, 10) || 2);
            const customMy = sharedMy.value !== '' ? parseFloat(sharedMy.value) : null;
            const myTry = customMy != null && customMy >= 0 ? Math.min(totalTry, customMy) : totalTry / ppl;
            const remTry = Math.max(0, totalTry - myTry);
            sharedPrev.textContent = `Kendi payın: ${formatMoney(myTry, state)} · Diğerlerinden alacak payı: ${formatMoney(remTry, state)}`;
          } else if (sharedPrev) {
            sharedPrev.textContent = '';
          }
        }

        // Plan çipleri tıklama
        if (hasPlans) {
          root.querySelectorAll('#sub-plan-picker .sub-plan-pill-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              const p = catalogService.plans.find((x) => x.id === btn.dataset.planId);
              if (!p) return;
              selectedPlanId = p.id;
              root.querySelectorAll('#sub-plan-picker .sub-plan-pill-btn').forEach((b) => b.classList.remove('active'));
              btn.classList.add('active');
              planNameInp.value = p.name;
              amtInp.value = p.amount;
              curSel.value = p.currency || 'TRY';
              cycleSel.value = p.cycle || 'monthly';
              monthWrap.style.display = cycleSel.value === 'monthly' ? 'none' : '';
              if (p.sharedDefault && p.sharedDefault >= 2) {
                sharedPeople.value = p.sharedDefault;
              }
              refreshLiveHints();
            });
          });
        }

        amtInp.addEventListener('input', refreshLiveHints);
        curSel.addEventListener('change', refreshLiveHints);
        sharedPeople.addEventListener('input', refreshLiveHints);
        sharedMy.addEventListener('input', refreshLiveHints);

        cycleSel.addEventListener('change', () => {
          monthWrap.style.display = cycleSel.value === 'monthly' ? 'none' : '';
        });

        statusSel.addEventListener('change', () => {
          trialWrap.style.display = statusSel.value === 'trial' ? '' : 'none';
        });

        sharedChk.addEventListener('change', () => {
          sharedFields.style.display = sharedChk.checked ? '' : 'none';
          refreshLiveHints();
        });

        root.querySelectorAll('#sub-color-grid .swatch-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedColor = btn.dataset.color;
            root.querySelectorAll('#sub-color-grid .swatch-btn').forEach((b) => b.classList.remove('selected'));
            btn.classList.add('selected');
          });
        });

        root.querySelector('#sub-cancel-btn').addEventListener('click', close);
        refreshLiveHints();

        root.querySelector('#sub-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const name = nameInp.value.trim();
          const planName = planNameInp.value.trim();
          const rawAmount = parseFloat(amtInp.value);
          const nativeCurrency = curSel.value;
          const billingCycle = cycleSel.value;
          const status = statusSel.value;
          const serviceCategory = root.querySelector('#sub-category').value;
          const trialEndDate = status === 'trial' ? root.querySelector('#sub-trial-end').value : null;
          const renewalDay = parseInt(root.querySelector('#sub-day').value, 10);
          const renewalMonth = parseInt(root.querySelector('#sub-month').value, 10);
          const accountId = root.querySelector('#sub-account').value || null;
          const paymentLabel = root.querySelector('#sub-pay-label').value.trim();

          if (!name || !(rawAmount >= 0)) return;
          const amountTry =
            nativeCurrency === 'TRY'
              ? rawAmount
              : App.Utils.toTry(rawAmount, nativeCurrency, state.rates);

          const shared = sharedChk.checked
            ? {
                enabled: true,
                peopleCount: Math.max(2, parseInt(sharedPeople.value, 10) || 2),
                myShareTry: sharedMy.value !== '' ? Math.max(0, parseFloat(sharedMy.value) || 0) : null,
              }
            : { enabled: false, peopleCount: 2, myShareTry: null };

          const payload = {
            templateId: existingSub ? existingSub.templateId : catalogService ? catalogService.id : null,
            short: existingSub ? existingSub.short : catalogService ? catalogService.short : '',
            name,
            planName,
            serviceCategory,
            amountTry,
            nativeCurrency,
            nativeAmount: rawAmount,
            billingCycle,
            renewalDay,
            renewalMonth,
            status,
            active: status !== 'paused',
            trialEndDate,
            accountId,
            paymentLabel,
            shared,
            color: selectedColor,
          };

          if (isEdit) {
            App.Store.updateSubscription(existingSub.id, payload);
            App.UI.showToast('Abonelik güncellendi.');
          } else {
            App.Store.addSubscription(payload);
            App.UI.showToast(`${name}${planName ? ' (' + planName + ')' : ''} eklendi.`);
          }
          close();
        });
      },
      { wide: true }
    );
  }

  App.Features = App.Features || {};
  App.Features.Subscriptions = {
    renderSubscriptionsView,
    openSubscriptionModal,
    getCatalog: () => catalogData,
    isCatalogLoadedFromNetwork: () => catalogLoadedFromNetwork,
  };
})(window);
