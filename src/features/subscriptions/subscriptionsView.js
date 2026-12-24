/* ==========================================================================
   Denkva v2 - Gelişmiş Abonelik Yönetimi & Bölgesel Plan Kataloğu (TR/Global/RU)
   - data/subscription-catalog.json (Network-First + bölgesel TR/GLOBAL/RU)
   - Tam i18n (TR · EN · RU), canlı TRY/USD/EUR/RUB dönüşümü
   - Temiz satır içi SVG ikonlar (sıfır gri emoji karesi)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const SERVICE_CATEGORIES = ['Eğlence', 'Yapay Zeka', 'Müzik', 'Bulut', 'Oyun', 'Yaşam', 'İletişim', 'Diğer'];

  const FALLBACK_CATALOG = {
    updatedAt: '2026-12',
    regions: {
      TR: {
        label: 'TR',
        note: {
          tr: 'Referans TR fiyatları · Aralık 2026 (düzenlenebilir)',
          en: 'Turkey reference prices · Dec 2026 (editable)',
          ru: 'Справочные цены TR · Декабрь 2026 (редактируемо)',
        },
        services: [
          {
            id: 'svc_youtube', name: 'YouTube', category: 'Eğlence', color: '#ff0000', short: 'YT',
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
            id: 'svc_gemini', name: 'Gemini (Google AI)', category: 'Yapay Zeka', color: '#4285f4', short: 'GM',
            keywords: 'gemini google ai',
            plans: [
              { id: 'gm_plus', name: 'Google AI Plus', amount: 199.99, currency: 'TRY', cycle: 'monthly' },
              { id: 'gm_pro', name: 'Google AI Pro', amount: 869.99, currency: 'TRY', cycle: 'monthly' },
              { id: 'gm_ultra5', name: 'Google AI Ultra 5x', amount: 4749.99, currency: 'TRY', cycle: 'monthly' },
              { id: 'gm_ultra20', name: 'Google AI Ultra 20x', amount: 8999.99, currency: 'TRY', cycle: 'monthly' },
            ],
          },
          {
            id: 'svc_chatgpt', name: 'ChatGPT', category: 'Yapay Zeka', color: '#10a37f', short: 'GP',
            keywords: 'chatgpt openai ai',
            plans: [
              { id: 'gpt_plus_usd', name: 'Plus (Canlı Kur)', amount: 20, currency: 'USD', cycle: 'monthly' },
              { id: 'gpt_plus_appstore', name: 'Plus (App Store TR)', amount: 999.99, currency: 'TRY', cycle: 'monthly' },
              { id: 'gpt_pro', name: 'Pro', amount: 200, currency: 'USD', cycle: 'monthly' },
            ],
          },
          {
            id: 'svc_custom', name: 'Özel / Diğer Abonelik', category: 'Diğer', color: '#6366f1', short: '+', isCustom: true,
            keywords: 'custom özel', plans: [],
          },
        ],
      },
      GLOBAL: {
        label: 'Global',
        note: {
          tr: 'Global USD referans fiyatları · Aralık 2026 (düzenlenebilir)',
          en: 'Global USD reference prices · Dec 2026 (editable)',
          ru: 'Глобальные цены в USD · Декабрь 2026 (редактируемо)',
        },
        services: [
          {
            id: 'gl_youtube', name: 'YouTube Premium', category: 'Eğlence', color: '#ff0000', short: 'YT',
            keywords: 'youtube premium',
            plans: [
              { id: 'gl_yt_ind', name: 'Individual', amount: 13.99, currency: 'USD', cycle: 'monthly' },
              { id: 'gl_yt_fam', name: 'Family', amount: 22.99, currency: 'USD', cycle: 'monthly', sharedDefault: 6 },
            ],
          },
          {
            id: 'gl_custom', name: 'Custom Subscription', category: 'Diğer', color: '#6366f1', short: '+', isCustom: true,
            keywords: 'custom', plans: [],
          },
        ],
      },
      RU: {
        label: 'RU',
        note: {
          tr: 'Rusya referans fiyatları · Aralık 2026 (düzenlenebilir)',
          en: 'Russia reference prices · Dec 2026 (editable)',
          ru: 'Справочные цены РФ · Декабрь 2026 (редактируемо)',
        },
        services: [
          {
            id: 'ru_yandex_plus', name: 'Яндекс Плюс', category: 'Eğlence', color: '#7c3aed', short: 'Я+',
            keywords: 'яндекс плюс yandex',
            plans: [{ id: 'ru_yp_mo', name: 'Плюс (до 4 чел.)', amount: 399, currency: 'RUB', cycle: 'monthly', sharedDefault: 4 }],
          },
          {
            id: 'ru_custom', name: 'Своя подписка', category: 'Diğer', color: '#6366f1', short: '+', isCustom: true,
            keywords: 'своя custom', plans: [],
          },
        ],
      },
    },
  };

  let catalogData = FALLBACK_CATALOG;
  let catalogLoadedFromNetwork = false;
  let catalogFetchStarted = false;
  let lastMountContainer = null;
  let manualRegionOverride = null; // null = follow active language ('TR' | 'GLOBAL' | 'RU')

  const uiFilter = {
    status: 'all',
    facet: 'all',
    sort: 'upcoming',
    catalogQuery: '',
  };

  function tr(key, params) {
    return App.I18n ? App.I18n.t(key, params) : key;
  }

  function getActiveRegion() {
    if (manualRegionOverride && ['TR', 'GLOBAL', 'RU'].includes(manualRegionOverride)) {
      return manualRegionOverride;
    }
    const lang = App.I18n ? App.I18n.getLang() : 'tr';
    if (lang === 'ru') return 'RU';
    if (lang === 'en') return 'GLOBAL';
    return 'TR';
  }

  function getRegionBlock() {
    const regKey = getActiveRegion();
    if (catalogData && catalogData.regions && catalogData.regions[regKey]) {
      return catalogData.regions[regKey];
    }
    if (catalogData && Array.isArray(catalogData.services)) {
      return { label: 'TR', note: catalogData.note || '', services: catalogData.services };
    }
    return FALLBACK_CATALOG.regions.TR;
  }

  function getRegionNote(block) {
    if (!block || !block.note) return '';
    if (typeof block.note === 'string') return block.note;
    const lang = App.I18n ? App.I18n.getLang() : 'tr';
    return block.note[lang] || block.note.en || block.note.tr || '';
  }

  function ensureCatalogLoaded() {
    if (catalogFetchStarted || typeof fetch !== 'function') return;
    if (location.protocol === 'file:') return;
    catalogFetchStarted = true;
    fetch('./data/subscription-catalog.json', { cache: 'no-cache' })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((json) => {
        if (json && (json.regions || Array.isArray(json.services))) {
          catalogData = json;
          catalogLoadedFromNetwork = true;
          if (lastMountContainer && lastMountContainer.isConnected) {
            renderCatalogGridOnly(lastMountContainer);
          }
        }
      })
      .catch(() => {
        // Çevrimdışında yedek katalog çalışır
      });
  }

  function formatCycleLabel(cycle) {
    if (cycle === 'yearly') return tr('subs.cycleYearly');
    if (cycle === 'quarterly') return tr('subs.cycleQuarterly');
    return tr('subs.cycleMonthly');
  }

  function formatNativeShort(amount, currency) {
    const val = Number(amount) || 0;
    const locale = App.I18n ? App.I18n.getIntlLocale() : 'tr-TR';
    const numStr = val.toLocaleString(locale, {
      minimumFractionDigits: val % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
    if (currency === 'USD') return `$${numStr}`;
    if (currency === 'EUR') return `€${numStr}`;
    if (currency === 'RUB') return `${numStr} ₽`;
    return `${numStr} ₺`;
  }

  function daysUntilIso(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
    const p = isoDate.split('-');
    const target = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.ceil((target - today) / 86400000);
  }

  function getLocalizedMonthNames(short) {
    const locale = App.I18n ? App.I18n.getIntlLocale() : 'tr-TR';
    const fmt = new Intl.DateTimeFormat(locale, { month: short ? 'short' : 'long' });
    const out = [];
    for (let m = 0; m < 12; m++) {
      out.push(fmt.format(new Date(2026, m, 1)));
    }
    return out;
  }

  function translateCat(catKey) {
    return App.I18n ? App.I18n.translateSubCategory(catKey) : catKey;
  }

  function buildCatalogCardsHtml(state) {
    const { escapeHtml } = App.Utils;
    const { renderIcon } = App.Icons;
    const block = getRegionBlock();
    const q = (uiFilter.catalogQuery || '').trim().toLowerCase();
    const services = (block && Array.isArray(block.services) ? block.services : []).filter((svc) => {
      if (!q) return true;
      const catLoc = translateCat(svc.category || 'Diğer');
      const hay = `${svc.name} ${svc.category || ''} ${catLoc} ${svc.keywords || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (services.length === 0) {
      return `<div class="hint-text" style="grid-column:1/-1; padding:14px 4px;">${escapeHtml(tr('subs.catalogNoMatch', { q: uiFilter.catalogQuery }))}</div>`;
    }

    const subs = state.subscriptions || [];
    const addedSvcIds = new Set(subs.filter((s) => s.templateId).map((s) => s.templateId));

    return services
      .map((svc) => {
        const planCount = Array.isArray(svc.plans) ? svc.plans.length : 0;
        const isAdded = addedSvcIds.has(svc.id);
        const countBadge = svc.isCustom
          ? tr('subs.customTemplate')
          : tr('subs.planCount', { count: planCount });
        const displayName = svc.isCustom ? tr('subs.addCustom') : svc.name;
        return `
          <button
            type="button"
            class="catalog-card catalog-card-btn ${svc.isCustom ? 'is-custom' : ''}"
            data-action="open-catalog-service"
            data-svc-id="${escapeHtml(svc.id)}"
          >
            <div class="catalog-card-top">
              <span class="sub-avatar sm" style="background:${escapeHtml(svc.color || '#6366f1')};">
                ${svc.isCustom ? renderIcon('plus', 15) : escapeHtml(svc.short || tr('subsExtra.defaultShort'))}
              </span>
              <div style="min-width:0; flex:1; text-align:left;">
                <div class="catalog-name">${escapeHtml(displayName)}</div>
                <div class="catalog-meta-row">
                  <span class="catalog-cat-tag">${escapeHtml(translateCat(svc.category || 'Diğer'))}</span>
                  <span class="catalog-plan-pill">${escapeHtml(countBadge)}</span>
                  ${isAdded ? `<span class="catalog-added-dot" title="${escapeHtml(tr('common.active'))}">${renderIcon('check', 13)}</span>` : ''}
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
    const block = getRegionBlock();
    grid.innerHTML = buildCatalogCardsHtml(state);
    const noteEl = container.querySelector('#sub-catalog-note');
    if (noteEl) {
      noteEl.textContent = getRegionNote(block);
    }
    const activeReg = getActiveRegion();
    container.querySelectorAll('[data-catalog-region]').forEach((b) => {
      b.classList.toggle('active', b.dataset.catalogRegion === activeReg);
    });
    bindCatalogButtons(container);
  }

  function bindCatalogButtons(container) {
    const block = getRegionBlock();
    container.querySelectorAll('[data-action="open-catalog-service"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const svcId = btn.dataset.svcId;
        const svc = (block.services || []).find((x) => x.id === svcId);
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

    const locale = App.I18n ? App.I18n.getIntlLocale() : 'tr-TR';
    filteredSubs.sort((a, b) => {
      if (uiFilter.sort === 'expensive') {
        return b.monthlyTry - a.monthlyTry || b.myCycleTry - a.myCycleTry;
      }
      if (uiFilter.sort === 'alpha') {
        return a.name.localeCompare(b.name, locale);
      }
      const rank = (st) => (st === 'paused' ? 2 : st === 'trial' ? 0 : 1);
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      return a.sortDays - b.sortDays;
    });

    const catBarHtml =
      subSum.categoryBreakdown && subSum.categoryBreakdown.length > 0
        ? `<div class="sub-cat-dist-card">
            <div class="sub-cat-dist-head">
              <span>${escapeHtml(tr('subs.catDistTitle'))}</span>
              <span class="hint-text">${escapeHtml(tr('subs.catDistCount', { count: subSum.activeCount }))}</span>
            </div>
            <div class="sub-cat-bar" role="img" aria-label="${escapeHtml(tr('subs.catDistTitle'))}">
              ${subSum.categoryBreakdown
                .map(
                  (c) =>
                    `<div class="sub-cat-seg" style="width:${Math.max(4, c.pct)}%; background:${escapeHtml(c.color)};" title="${escapeHtml(translateCat(c.name))}: ${formatMoney(c.amountTry, state)} (${c.pct}%)"></div>`
                )
                .join('')}
            </div>
            <div class="sub-cat-legend">
              ${subSum.categoryBreakdown
                .map(
                  (c) =>
                    `<span class="sub-cat-leg-item"><i style="background:${escapeHtml(c.color)};"></i>${escapeHtml(translateCat(c.name))} <strong>${c.pct}%</strong></span>`
                )
                .join('')}
            </div>
          </div>`
        : '';

    const usedCats = Array.from(new Set(enrichedSubs.map((s) => s.serviceCategory || 'Diğer')));
    const usedAccIds = Array.from(new Set(enrichedSubs.filter((s) => s.accountId && accountById[s.accountId]).map((s) => s.accountId)));
    const facetOptionsHtml = `
      <option value="all" ${uiFilter.facet === 'all' ? 'selected' : ''}>${escapeHtml(tr('subs.allFacets'))}</option>
      ${
        usedCats.length > 0
          ? `<optgroup label="${escapeHtml(tr('subs.groupCategory'))}">
              ${usedCats.map((c) => `<option value="cat:${escapeHtml(c)}" ${uiFilter.facet === 'cat:' + c ? 'selected' : ''}>${escapeHtml(translateCat(c))}</option>`).join('')}
            </optgroup>`
          : ''
      }
      ${
        usedAccIds.length > 0
          ? `<optgroup label="${escapeHtml(tr('subs.groupAccount'))}">
              ${usedAccIds.map((id) => `<option value="acc:${escapeHtml(id)}" ${uiFilter.facet === 'acc:' + id ? 'selected' : ''}>${escapeHtml(accountById[id].name)}</option>`).join('')}
            </optgroup>`
          : ''
      }
    `;

    const monthNamesShort = getLocalizedMonthNames(true);
    const subsListHtml =
      enrichedSubs.length === 0
        ? App.UI.renderEmptyState({
            iconName: 'repeat',
            title: tr('subs.emptyTitle'),
            desc: tr('subs.emptyDesc'),
            actionId: 'empty-add-sub-btn',
            actionLabel: '+ ' + tr('subs.addCustom'),
            actionClass: 'btn-primary',
          })
        : filteredSubs.length === 0
        ? `<div class="hint-text" style="padding:18px 8px; text-align:center;">${escapeHtml(tr('subs.noFilterMatch'))}</div>`
        : `<div class="list-stack">
            ${filteredSubs
              .map((sub) => {
                const isPaused = sub.status === 'paused';
                const isTrial = sub.status === 'trial';
                const isYearly = sub.billingCycle === 'yearly';
                const isQuarterly = sub.billingCycle === 'quarterly';
                const isForeign =
                  sub.nativeCurrency &&
                  sub.nativeCurrency !== (state.currency || 'TRY') &&
                  ['USD', 'EUR', 'RUB', 'TRY'].includes(sub.nativeCurrency);
                const isShared = Boolean(sub.shared && sub.shared.enabled);
                const alreadyBooked = sub.lastPaidPeriodKey === curPeriodKey;

                let statusBadge = '';
                if (isPaused) {
                  statusBadge = `<span class="sub-badge muted">${escapeHtml(tr('common.paused'))}</span>`;
                } else if (isTrial) {
                  const td = sub.trialDaysLeft;
                  const urgent = td != null && td <= 3;
                  const trialTxt =
                    td == null
                      ? tr('common.trial')
                      : td <= 0
                      ? tr('subs.trialEndsToday')
                      : td <= 3
                      ? tr('subs.trialEndsIn', { days: td })
                      : tr('subs.trialLeft', { days: td });
                  statusBadge = `<span class="sub-badge sub-badge-ico ${urgent ? 'urgent' : 'trial'}">${renderIcon(urgent ? 'alert-triangle' : 'clock', 12)} ${escapeHtml(trialTxt)}</span>`;
                } else {
                  const days = sub.renewalInfo.daysLeft;
                  statusBadge =
                    days === 0
                      ? `<span class="sub-badge urgent">${escapeHtml(tr('subs.renewsToday'))}</span>`
                      : days <= 5
                      ? `<span class="sub-badge soon">${escapeHtml(tr('common.daysLeft', { days }))}</span>`
                      : `<span class="sub-badge">${escapeHtml(tr('common.daysLeft', { days }))}</span>`;
                }

                const dateBadgeLabel = isYearly
                  ? `${tr('subs.cycleYearly')} · ${sub.renewalDay} ${monthNamesShort[(sub.renewalMonth || 1) - 1] || ''}`
                  : isQuarterly
                  ? `${tr('subs.cycleQuarterly')} · ${tr('subs.dayOfMonth', { day: sub.renewalDay })}`
                  : tr('subs.dayOfMonth', { day: sub.renewalDay });

                const linkedAcc = sub.accountId ? accountById[sub.accountId] : null;
                const payMethodLabel = linkedAcc ? linkedAcc.name : sub.paymentLabel || '';

                const hikeInfo = priceHikes.bySubId ? priceHikes.bySubId[sub.id] : null;
                const hikeBadgeHtml = hikeInfo
                  ? `<span class="price-hike-badge sub-badge-ico" title="${escapeHtml(tr('subs.priceUpdateTitle'))}">${renderIcon('trending-up', 12)} ${escapeHtml(tr('subs.hikeBadge', { pct: hikeInfo.pct, prev: formatMoney(hikeInfo.previousAmountTry, state), cur: formatMoney(hikeInfo.currentAmountTry, state) }))}</span>`
                  : '';

                const metaParts = [];
                if (sub.serviceCategory) metaParts.push(translateCat(sub.serviceCategory));
                if (isForeign) {
                  metaParts.push(`${formatNativeShort(sub.nativeAmount, sub.nativeCurrency)} (${tr('subs.liveRate')})`);
                }
                if (isYearly || isQuarterly) {
                  metaParts.push(tr('subs.monthlyEq', { amount: formatMoney(sub.monthlyTry, state) }));
                } else if (!isTrial) {
                  metaParts.push(sub.renewalInfo.dateLabel);
                }

                const remainderTry = isShared ? Math.max(0, sub.totalCycleTry - sub.myCycleTry) : 0;
                const sharedLineHtml = isShared
                  ? `<div class="sub-shared-line">
                      <span class="sub-badge-ico">${renderIcon('users', 13)} ${escapeHtml(tr('subs.sharedLine', { count: sub.shared.peopleCount, my: formatMoney(sub.myCycleTry, state), total: formatMoney(sub.totalCycleTry, state) }))}</span>
                      ${
                        remainderTry > 0
                          ? `<button type="button" class="chip-link-btn" data-action="sub-to-receivable" data-id="${sub.id}">${escapeHtml(tr('subs.toReceivable', { amount: formatMoney(remainderTry, state) }))}</button>`
                          : ''
                      }
                    </div>`
                  : '';

                const cycleSuffix = isYearly
                  ? tr('common.perYear')
                  : isQuarterly
                  ? tr('common.perQuarter')
                  : tr('common.perMonth');

                return `
                  <div class="list-item sub-pro-item ${isPaused ? 'sub-inactive' : ''}">
                    <div class="list-item-left" style="align-items:flex-start;">
                      <span class="sub-avatar" style="background:${escapeHtml(sub.color || '#6366f1')};">
                        ${escapeHtml(sub.short || tr('subsExtra.defaultShort'))}
                      </span>
                      <div style="min-width:0; flex:1;">
                        <div class="item-title" style="flex-wrap:wrap; gap:6px;">
                          <span>${escapeHtml(sub.name)}</span>
                          ${sub.planName ? `<span class="sub-plan-chip">${escapeHtml(sub.planName)}</span>` : ''}
                          <span class="row-date-badge">${escapeHtml(dateBadgeLabel)}</span>
                          ${statusBadge}
                          ${payMethodLabel ? `<span class="sub-card-tag sub-badge-ico">${renderIcon('credit-card', 12)} ${escapeHtml(payMethodLabel)}</span>` : ''}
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
                        <span class="sub-cycle-mini">${escapeHtml(cycleSuffix + (isShared ? tr('subs.myShareSuffix') : ''))}</span>
                      </div>

                      <div class="sub-action-bar">
                        ${
                          !isPaused && !isTrial
                            ? `<button
                                type="button"
                                class="status-toggle-pill sm sub-badge-ico ${alreadyBooked ? 'received' : 'expected'}"
                                data-action="pay-sub-expense"
                                data-id="${sub.id}"
                              >
                                ${renderIcon('check', 12)} ${escapeHtml(alreadyBooked ? tr('subs.bookedBtn') : tr('subs.payAndBookBtn'))}
                              </button>`
                            : ''
                        }
                        <button type="button" class="btn-icon-sm" data-action="price-update-sub" data-id="${sub.id}" title="${escapeHtml(tr('subs.priceUpdateTitle'))}">
                          ${renderIcon('trending-up', 15)}
                        </button>
                        <button type="button" class="btn-icon-sm" data-action="edit-sub" data-id="${sub.id}" title="${escapeHtml(tr('common.edit'))}">
                          ${renderIcon('edit', 15)}
                        </button>
                        <button type="button" class="btn-icon-sm danger" data-action="delete-sub" data-id="${sub.id}" title="${escapeHtml(tr('common.delete'))}">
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
    const nextRenewalMain = nextR ? nextR.name : tr('common.none');
    const nextRenewalSub = nextR
      ? nextR.isTrial
        ? nextR.daysLeft <= 0
          ? tr('subs.trialEndsToday')
          : tr('subs.trialEndsIn', { days: nextR.daysLeft })
        : nextR.daysLeft === 0
        ? `${tr('common.today')} (${formatMoney(nextR.amountTry, state)})`
        : `${tr('common.daysLeft', { days: nextR.daysLeft })} · ${nextR.dateLabel}`
      : tr('subs.kpiNextEmpty');

    const activeRegion = getActiveRegion();
    const regionBlock = getRegionBlock();

    container.innerHTML = `
      <div class="kpi-grid sub-kpi-grid-4">
        <div class="kpi-card highlight">
          <div class="kpi-label">${escapeHtml(tr('subs.kpiMonthly'))}</div>
          <div class="kpi-value">${formatMoney(subSum.monthlyLoadTry, state)}</div>
          <div class="kpi-meta">${escapeHtml(tr('subs.kpiMonthlyMeta', { active: subSum.activeCount, trial: subSum.trialCount, paused: subSum.pausedCount }))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${escapeHtml(tr('subs.kpiYearly'))}</div>
          <div class="kpi-value">${formatMoney(subSum.yearlyTotalTry, state)}</div>
          <div class="kpi-meta">${escapeHtml(tr('subs.kpiYearlyMeta'))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${escapeHtml(tr('subs.kpiRemaining'))}</div>
          <div class="kpi-value">${formatMoney(subSum.remainingThisMonthTry, state)}</div>
          <div class="kpi-meta">${escapeHtml(tr('subs.kpiRemainingMeta'))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${escapeHtml(tr('subs.kpiNext'))}</div>
          <div class="kpi-value" style="font-size:1.05rem;">${escapeHtml(nextRenewalMain)}</div>
          <div class="kpi-meta">${escapeHtml(nextRenewalSub)}</div>
        </div>
      </div>

      ${catBarHtml}

      <section class="card">
        <div class="card-header" style="flex-wrap:wrap; gap:10px;">
          <div style="min-width:0;">
            <h2 class="card-title">${renderIcon('repeat', 18)} ${escapeHtml(tr('subs.mySubsTitle'))}</h2>
            <p class="card-subtitle">${escapeHtml(tr('subs.mySubsSub'))}</p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" id="sub-export-ics-btn" class="btn btn-secondary btn-sm">
              ${renderIcon('calendar', 14)} ${escapeHtml(tr('subs.exportIcs'))}
            </button>
            <button type="button" id="add-custom-sub-btn" class="btn btn-primary btn-sm">
              ${renderIcon('plus', 15)} ${escapeHtml(tr('subs.addCustom'))}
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
              ? tr('subs.hikeStripExtra', { count: expHikes.length, impact: formatMoney(expImpact, state) })
              : '';
          return `<div class="price-hike-summary-strip">
            <span class="sub-badge-ico">${renderIcon('trending-up', 14)} <span>${tr('subs.hikeStrip', { count: subHikes.length, impact: formatMoney(subImpact, state) })}${extraExpNote}</span></span>
          </div>`;
        })()}

        ${
          enrichedSubs.length > 0
            ? `<div class="sub-filter-toolbar">
                <div class="sub-status-pills" role="group">
                  ${[
                    { id: 'all', label: tr('subs.filterAll', { count: enrichedSubs.length }) },
                    { id: 'active', label: tr('subs.filterActive', { count: subSum.activeCount }) },
                    { id: 'trial', label: tr('subs.filterTrial', { count: subSum.trialCount }) },
                    { id: 'paused', label: tr('subs.filterPaused', { count: subSum.pausedCount }) },
                  ]
                    .map(
                      (st) =>
                        `<button type="button" class="chip ${uiFilter.status === st.id ? 'active' : ''}" data-sub-status="${st.id}">${escapeHtml(st.label)}</button>`
                    )
                    .join('')}
                </div>
                <div class="sub-filter-selects">
                  <select id="sub-facet-filter" class="select select-sm">
                    ${facetOptionsHtml}
                  </select>
                  <select id="sub-sort-select" class="select select-sm">
                    <option value="upcoming" ${uiFilter.sort === 'upcoming' ? 'selected' : ''}>${escapeHtml(tr('subs.sortUpcoming'))}</option>
                    <option value="expensive" ${uiFilter.sort === 'expensive' ? 'selected' : ''}>${escapeHtml(tr('subs.sortExpensive'))}</option>
                    <option value="alpha" ${uiFilter.sort === 'alpha' ? 'selected' : ''}>${escapeHtml(tr('subs.sortAlpha'))}</option>
                  </select>
                </div>
              </div>`
            : ''
        }

        ${subsListHtml}
      </section>

      <section class="card">
        <div class="card-header" style="flex-wrap:wrap; gap:10px; align-items:center;">
          <div style="min-width:0;">
            <h2 class="card-title">${escapeHtml(tr('subs.catalogTitle'))}</h2>
            <p class="card-subtitle" id="sub-catalog-note">
              ${escapeHtml(getRegionNote(regionBlock))}
            </p>
          </div>
          <div class="sub-catalog-controls">
            <div class="sub-region-pills" role="group" aria-label="${escapeHtml(tr('subs.regionLabel'))}">
              <button type="button" class="chip ${activeRegion === 'TR' ? 'active' : ''}" data-catalog-region="TR">TR</button>
              <button type="button" class="chip ${activeRegion === 'GLOBAL' ? 'active' : ''}" data-catalog-region="GLOBAL">Global</button>
              <button type="button" class="chip ${activeRegion === 'RU' ? 'active' : ''}" data-catalog-region="RU">RU</button>
            </div>
            <div class="sub-catalog-search-wrap">
              <input
                id="sub-catalog-search"
                type="search"
                class="input input-sm"
                placeholder="${escapeHtml(tr('subs.catalogSearch'))}"
                value="${escapeHtml(uiFilter.catalogQuery)}"
              />
            </div>
          </div>
        </div>
        <div class="catalog-grid sub-catalog-pro-grid" id="sub-catalog-grid">
          ${buildCatalogCardsHtml(state)}
        </div>
      </section>
    `;

    container.querySelector('#add-custom-sub-btn').addEventListener('click', () => openSubscriptionModal(null, null));
    const emptySubBtn = container.querySelector('#empty-add-sub-btn');
    if (emptySubBtn) emptySubBtn.addEventListener('click', () => openSubscriptionModal(null, null));

    const icsBtn = container.querySelector('#sub-export-ics-btn');
    if (icsBtn) {
      icsBtn.addEventListener('click', () => {
        if (!App.CalendarExport || !App.CalendarExport.exportSubscriptionsIcs) return;
        const res = App.CalendarExport.exportSubscriptionsIcs();
        if (res && res.ok) {
          App.UI.showToast(tr('subs.icsDownloaded', { count: res.count }));
        } else {
          App.UI.showToast((res && res.error) || tr('subsExtra.icsEmptyError'));
        }
      });
    }

    container.querySelectorAll('[data-sub-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiFilter.status = btn.dataset.subStatus;
        renderSubscriptionsView(container);
      });
    });

    container.querySelectorAll('[data-catalog-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        manualRegionOverride = btn.dataset.catalogRegion;
        renderCatalogGridOnly(container);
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

    const searchInp = container.querySelector('#sub-catalog-search');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        uiFilter.catalogQuery = searchInp.value;
        renderCatalogGridOnly(container);
      });
    }

    bindCatalogButtons(container);

    container.querySelectorAll('[data-action="pay-sub-expense"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = App.Store.markSubscriptionPaidToExpense(btn.dataset.id);
        if (res && res.ok) {
          App.UI.showToast(tr('subs.bookedToast', { amount: formatMoney(res.amountTry, App.Store.getState()) }));
        } else if (res && res.duplicate) {
          App.UI.showToast(tr('subs.dupBookedToast'));
        }
      });
    });

    container.querySelectorAll('[data-action="sub-to-receivable"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = enrichedSubs.find((s) => s.id === btn.dataset.id);
        if (!sub) return;
        const remainderTry = Math.max(0, sub.totalCycleTry - sub.myCycleTry);
        if (!(remainderTry > 0)) return;
        if (App.Store.addReceivable) {
          App.Store.addReceivable({
            title: `${sub.name} (${sub.shared.peopleCount})`,
            amountTry: remainderTry,
            expectedDate: '',
            note: sub.planName || '',
          });
          App.UI.showToast(tr('subs.addedReceivableToast', { amount: formatMoney(remainderTry, state) }));
        }
      });
    });

    container.querySelectorAll('[data-action="price-update-sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = (state.subscriptions || []).find((s) => s.id === btn.dataset.id);
        if (sub) openPriceUpdateModal(sub);
      });
    });

    container.querySelectorAll('[data-action="edit-sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = (state.subscriptions || []).find((s) => s.id === btn.dataset.id);
        if (sub) openSubscriptionModal(sub, null);
      });
    });

    container.querySelectorAll('[data-action="delete-sub"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteSubscription(btn.dataset.id);
        if (!removed) return;
        App.UI.showToast(tr('subs.deletedToast'), {
          actionLabel: tr('common.undo'),
          duration: 5000,
          onAction: () => {
            App.Store.restoreSubscription(removed.item, removed.index);
            App.UI.showToast(tr('subs.restoredToast'));
          },
        });
      });
    });
  }

  function openPriceUpdateModal(sub) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const locale = App.I18n ? App.I18n.getIntlLocale() : 'tr-TR';
    const curNativeCurr = sub.nativeCurrency || 'TRY';
    const curNativeAmt = sub.nativeAmount != null ? Number(sub.nativeAmount) : Number(sub.amountTry) || 0;
    const curTotalTry = App.Store.getSubscriptionCycleTotalTry
      ? App.Store.getSubscriptionCycleTotalTry(sub, state)
      : Number(sub.amountTry) || 0;

    const history = Array.isArray(sub.priceHistory) ? sub.priceHistory.slice().reverse() : [];
    const historyHtml =
      history.length > 0
        ? `<div class="sub-price-history-box">
            <div class="hint-text" style="font-weight:700; margin-bottom:4px;">${escapeHtml(tr('subsExtra.priceHistoryTitle'))}</div>
            ${history
              .slice(0, 5)
              .map((h) => {
                const dStr = h.changedAt ? new Date(h.changedAt).toLocaleDateString(locale) : '';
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
          ${escapeHtml(tr('subsExtra.currentPriceLabel'))} <strong>${formatNativeShort(curNativeAmt, curNativeCurr)}</strong> (${formatMoney(curTotalTry, state)})
        </div>
        <div class="form-grid cols-2">
          <div class="field">
            <label for="spu-amount">${escapeHtml(tr('subs.amount'))}</label>
            <input id="spu-amount" class="input" type="number" min="0" step="any" required value="${curNativeAmt}" />
          </div>
          <div class="field">
            <label for="spu-currency">${escapeHtml(tr('subs.currency'))}</label>
            <select id="spu-currency" class="select">
              <option value="TRY" ${curNativeCurr === 'TRY' ? 'selected' : ''}>₺ TRY</option>
              <option value="USD" ${curNativeCurr === 'USD' ? 'selected' : ''}>$ USD</option>
              <option value="EUR" ${curNativeCurr === 'EUR' ? 'selected' : ''}>€ EUR</option>
              <option value="RUB" ${curNativeCurr === 'RUB' ? 'selected' : ''}>₽ RUB</option>
            </select>
          </div>
        </div>
        <div id="spu-diff-preview" class="sub-live-preview"></div>
        ${historyHtml}
        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="spu-cancel" class="btn btn-secondary">${escapeHtml(tr('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(tr('common.update'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(`${tr('subs.priceUpdateTitle')} — ${sub.name}`, html, (root, close) => {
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
        const fxNote = `${formatMoney(nextTry, state)} · `;
        if (Math.abs(diff) < 0.5) {
          prevBox.textContent = tr('subsExtra.noPriceChange', { amount: formatMoney(nextTry, state) });
        } else if (diff > 0) {
          prevBox.innerHTML = `${fxNote}<span style="color:var(--danger); font-weight:700;">+${pct}% (+${formatMoney(diff, state)})</span>`;
        } else {
          prevBox.innerHTML = `${fxNote}<span style="color:var(--success); font-weight:700;">-${Math.abs(pct)}% (${formatMoney(diff, state)})</span>`;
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
        App.UI.showToast(tr('subs.updatedToast'));
      });
    });
  }

  function openSubscriptionModal(existingSub, catalogService) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const isEdit = Boolean(existingSub);
    const hasPlans = Boolean(catalogService && Array.isArray(catalogService.plans) && catalogService.plans.length > 0);
    const defaultPlan = hasPlans ? catalogService.plans[0] : null;

    let selectedColor = existingSub ? existingSub.color : catalogService ? catalogService.color : '#6366f1';
    let selectedPlanId = defaultPlan ? defaultPlan.id : '';

    const initName = existingSub ? existingSub.name : catalogService ? catalogService.name : '';
    const initPlanName = existingSub ? existingSub.planName || '' : defaultPlan ? defaultPlan.name : '';
    const initCat = existingSub ? existingSub.serviceCategory || 'Diğer' : catalogService ? catalogService.category || 'Diğer' : 'Diğer';
    const initCycle = existingSub ? existingSub.billingCycle || 'monthly' : defaultPlan ? defaultPlan.cycle || 'monthly' : 'monthly';
    const initCurr = existingSub
      ? existingSub.nativeCurrency || 'TRY'
      : defaultPlan
      ? defaultPlan.currency || 'TRY'
      : state.currency || 'TRY';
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
    const currSym = (App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY).symbol;

    const monthNames = getLocalizedMonthNames(false);
    const monthOptions = monthNames
      .map((m, idx) => `<option value="${idx + 1}" ${initMonth === idx + 1 ? 'selected' : ''}>${escapeHtml(m)}</option>`)
      .join('');

    let dayOptions = '';
    for (let d = 1; d <= 31; d++) {
      dayOptions += `<option value="${d}" ${initDay === d ? 'selected' : ''}>${escapeHtml(tr('subs.dayOfMonth', { day: d }))}</option>`;
    }

    const catOptions = SERVICE_CATEGORIES.map(
      (c) => `<option value="${escapeHtml(c)}" ${initCat === c ? 'selected' : ''}>${escapeHtml(translateCat(c))}</option>`
    ).join('');

    const accounts = state.accounts || [];
    const accOptions =
      `<option value="">${escapeHtml(tr('common.unspecified'))}</option>` +
      accounts.map((a) => `<option value="${escapeHtml(a.id)}" ${initAccId === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');

    const planChipsHtml = hasPlans
      ? `<div class="field">
          <label>${escapeHtml(tr('subs.choosePlan'))} <span class="hint-text" style="font-weight:400;">${escapeHtml(tr('subs.choosePlanHint'))}</span></label>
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
                <span class="sub-plan-pill-price">${escapeHtml(formatNativeShort(p.amount, p.currency))}${p.cycle === 'yearly' ? tr('common.perYear') : p.cycle === 'quarterly' ? tr('common.perQuarter') : tr('common.perMonth')}</span>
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
          aria-label="${escapeHtml(tr('common.color'))}"
        ></button>
      `
    ).join('');

    const html = `
      <form id="sub-form" class="form-grid" style="gap:10px;">
        ${planChipsHtml}

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-name">${escapeHtml(tr('subs.serviceName'))}</label>
            <input id="sub-name" class="input" type="text" required placeholder="${escapeHtml(tr('subsExtra.serviceNamePlaceholder'))}" value="${escapeHtml(initName)}" />
          </div>
          <div class="field">
            <label for="sub-plan-name">${escapeHtml(tr('subs.planName'))}</label>
            <input id="sub-plan-name" class="input" type="text" placeholder="${escapeHtml(tr('subsExtra.planNamePlaceholder'))}" value="${escapeHtml(initPlanName)}" />
          </div>
        </div>

        <div class="form-grid cols-3-sub">
          <div class="field">
            <label for="sub-amount">${escapeHtml(tr('subs.amount'))}</label>
            <input id="sub-amount" class="input" type="number" min="0" step="any" required value="${initAmt}" />
          </div>
          <div class="field">
            <label for="sub-currency">${escapeHtml(tr('subs.currency'))}</label>
            <select id="sub-currency" class="select">
              <option value="TRY" ${initCurr === 'TRY' ? 'selected' : ''}>₺ TRY</option>
              <option value="USD" ${initCurr === 'USD' ? 'selected' : ''}>$ USD</option>
              <option value="EUR" ${initCurr === 'EUR' ? 'selected' : ''}>€ EUR</option>
              <option value="RUB" ${initCurr === 'RUB' ? 'selected' : ''}>₽ RUB</option>
            </select>
          </div>
          <div class="field">
            <label for="sub-cycle">${escapeHtml(tr('subs.cycle'))}</label>
            <select id="sub-cycle" class="select">
              <option value="monthly" ${initCycle === 'monthly' ? 'selected' : ''}>${escapeHtml(tr('subs.cycleMonthly'))}</option>
              <option value="quarterly" ${initCycle === 'quarterly' ? 'selected' : ''}>${escapeHtml(tr('subs.cycleQuarterly'))}</option>
              <option value="yearly" ${initCycle === 'yearly' ? 'selected' : ''}>${escapeHtml(tr('subs.cycleYearly'))}</option>
            </select>
          </div>
        </div>

        <div id="sub-fx-live-box" class="sub-live-preview" style="display:none;"></div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-status">${escapeHtml(tr('subs.status'))}</label>
            <select id="sub-status" class="select">
              <option value="active" ${initStatus === 'active' ? 'selected' : ''}>${escapeHtml(tr('common.active'))}</option>
              <option value="trial" ${initStatus === 'trial' ? 'selected' : ''}>${escapeHtml(tr('common.trial'))}</option>
              <option value="paused" ${initStatus === 'paused' ? 'selected' : ''}>${escapeHtml(tr('common.paused'))}</option>
            </select>
          </div>
          <div class="field">
            <label for="sub-category">${escapeHtml(tr('subs.category'))}</label>
            <select id="sub-category" class="select">${catOptions}</select>
          </div>
        </div>

        <div class="field" id="sub-trial-wrap" style="${initStatus === 'trial' ? '' : 'display:none;'}">
          <label for="sub-trial-end">${escapeHtml(tr('subs.trialEndLabel'))}</label>
          <input id="sub-trial-end" class="input" type="date" value="${escapeHtml(initTrialEnd)}" />
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-day">${escapeHtml(tr('subs.renewalDay'))}</label>
            <select id="sub-day" class="select">${dayOptions}</select>
          </div>
          <div class="field" id="sub-month-wrap" style="${initCycle === 'monthly' ? 'display:none;' : ''}">
            <label for="sub-month">${escapeHtml(tr('subs.renewalMonth'))}</label>
            <select id="sub-month" class="select">${monthOptions}</select>
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="sub-account">${escapeHtml(tr('subs.linkedAccount'))}</label>
            <select id="sub-account" class="select">${accOptions}</select>
          </div>
          <div class="field">
            <label for="sub-pay-label">${escapeHtml(tr('subs.payLabel'))}</label>
            <input id="sub-pay-label" class="input" type="text" placeholder="${escapeHtml(tr('subsExtra.payLabelPlaceholder'))}" value="${escapeHtml(initPayLabel)}" />
          </div>
        </div>

        <div class="sub-shared-box">
          <label class="sub-shared-toggle">
            <input type="checkbox" id="sub-shared-chk" ${initShared.enabled ? 'checked' : ''} />
            <span>${escapeHtml(tr('subs.sharedToggle'))}</span>
          </label>
          <div id="sub-shared-fields" class="form-grid cols-2" style="margin-top:8px; ${initShared.enabled ? '' : 'display:none;'}">
            <div class="field">
              <label for="sub-shared-people">${escapeHtml(tr('subs.peopleCount'))}</label>
              <input id="sub-shared-people" class="input" type="number" min="2" max="20" value="${initShared.peopleCount || 2}" />
            </div>
            <div class="field">
              <label for="sub-shared-my">${escapeHtml(tr('subs.myShareInput', { sym: currSym }))}</label>
              <input id="sub-shared-my" class="input" type="number" min="0" step="any" value="${initShared.myShareTry != null ? initShared.myShareTry : ''}" />
            </div>
            <div id="sub-shared-preview" class="hint-text" style="grid-column:1/-1;"></div>
          </div>
        </div>

        <div class="field">
          <label>${escapeHtml(tr('common.color'))}</label>
          <div class="swatch-grid" id="sub-color-grid">${swatchesHtml}</div>
        </div>

        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="sub-cancel-btn" class="btn btn-secondary">${escapeHtml(tr('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(isEdit ? tr('common.update') : tr('subs.submitAdd'))}</button>
        </div>
      </form>
    `;

    const modalTitle = isEdit
      ? tr('subs.modalEdit')
      : catalogService
      ? tr('subs.modalPlanPick', { name: catalogService.name })
      : tr('subs.modalAddCustom');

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

          if (cur !== (state.currency || 'TRY') && raw > 0) {
            fxBox.style.display = '';
            fxBox.innerHTML = `${escapeHtml(tr('subs.liveFxReadout', { amount: formatMoney(totalTry, state) }))}`;
          } else {
            fxBox.style.display = 'none';
          }

          if (sharedChk.checked && totalTry > 0) {
            const ppl = Math.max(2, parseInt(sharedPeople.value, 10) || 2);
            const customMy = sharedMy.value !== '' ? parseFloat(sharedMy.value) : null;
            const myTry = customMy != null && customMy >= 0 ? Math.min(totalTry, customMy) : totalTry / ppl;
            const remTry = Math.max(0, totalTry - myTry);
            sharedPrev.textContent = tr('subs.sharedPreview', { my: formatMoney(myTry, state), rem: formatMoney(remTry, state) });
          } else if (sharedPrev) {
            sharedPrev.textContent = '';
          }
        }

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
        cycleSel.addEventListener('change', () => { monthWrap.style.display = cycleSel.value === 'monthly' ? 'none' : ''; });
        statusSel.addEventListener('change', () => { trialWrap.style.display = statusSel.value === 'trial' ? '' : 'none'; });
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
            App.UI.showToast(tr('subs.updatedToast'));
          } else {
            App.Store.addSubscription(payload);
            App.UI.showToast(tr('subs.addedToast', { name: name + (planName ? ' (' + planName + ')' : '') }));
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
    getActiveRegion,
    setCatalogRegion: (reg) => { manualRegionOverride = reg; },
    isCatalogLoadedFromNetwork: () => catalogLoadedFromNetwork,
  };
})(window);
