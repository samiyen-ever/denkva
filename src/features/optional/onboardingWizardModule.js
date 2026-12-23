/* ==========================================================================
   MaaşAkışı v2 — Aşama 1: "Hazırsan Başlayalım" İlk Karşılama Sihirbazı
   Karşılama + 5 Opsiyonel Adım · Materiality 2.0 · Sıfır Veri Kaybı Garantisi
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const META_KEY = 'maas_akisi_onboarding_meta_v1';
  const LEGACY_DONE_KEY = 'maas_akisi_onboarding_done';

  let navigateTabFn = null;
  let wizardState = null;

  const PROFILE_CONFIG = {
    salary: {
      id: 'salary',
      icon: '💼',
      title: 'Çalışıyorum (Maaş)',
      desc: 'Düzenli aylık maaş ve temel ev/fatura giderleri',
      incomeTitle: 'Maaşın ve varsa ek gelirlerin',
      primaryLabel: 'Aylık Net Maaş',
      primaryDefaultName: 'Maaş',
      primaryPlaceholder: 'Örn: 48000',
      extraBtn: '+ Ek gelir ekle',
      fixedHint: 'Her ay düzenli çıkan 1–2 sabit giderini işaretleyip tutarını yazabilirsin.',
      fixedTemplates: [
        { key: 'rent', title: 'Ev Kirası', categoryId: 'cat_kira', placeholder: 'Örn: 18000' },
        { key: 'bills', title: 'Elektrik, Su & İnternet', categoryId: 'cat_fatura', placeholder: 'Örn: 2200' },
        { key: 'transit', title: 'Aidat / Ulaşım', categoryId: 'cat_ulasim', placeholder: 'Örn: 1800' },
      ],
    },
    student: {
      id: 'student',
      icon: '🎓',
      title: 'Öğrenciyim (Harçlık / Burs)',
      desc: 'Aylık harçlık, KYK/burs ve yurt/ulaşım giderleri',
      incomeTitle: 'Aylık harçlık / bursun',
      primaryLabel: 'Aylık Harçlık / Burs',
      primaryDefaultName: 'Harçlık / Burs',
      primaryPlaceholder: 'Örn: 12000',
      extraBtn: '+ Ek harçlık / burs ekle',
      fixedHint: 'Yurt, telefon veya ulaşım gibi düzenli ödemelerini seçip doldurabilirsin.',
      fixedTemplates: [
        { key: 'rent', title: 'Yurt / Ev Kirası', categoryId: 'cat_kira', placeholder: 'Örn: 6000' },
        { key: 'bills', title: 'Telefon & İnternet', categoryId: 'cat_fatura', placeholder: 'Örn: 450' },
        { key: 'transit', title: 'Ulaşım / Kart', categoryId: 'cat_ulasim', placeholder: 'Örn: 600' },
      ],
    },
    freelance: {
      id: 'freelance',
      icon: '💻',
      title: 'Serbest / Ek İş',
      desc: 'Değişken proje kazançları ve düzenli iş/yaşam sabitleri',
      incomeTitle: 'Ortalama aylık kazancın',
      primaryLabel: 'Tahmini Aylık Ana Kazanç',
      primaryDefaultName: 'Serbest / Proje Geliri',
      primaryPlaceholder: 'Örn: 55000',
      extraBtn: '+ Ek proje / müşteri ekle',
      fixedHint: 'Aylık mutlaka ödemen gereken sabit giderlerini seçebilirsin.',
      fixedTemplates: [
        { key: 'rent', title: 'Kira / Ofis', categoryId: 'cat_kira', placeholder: 'Örn: 16000' },
        { key: 'bills', title: 'Faturalar & İnternet', categoryId: 'cat_fatura', placeholder: 'Örn: 2500' },
        { key: 'transit', title: 'Ulaşım / Çalışma Alanı', categoryId: 'cat_ulasim', placeholder: 'Örn: 2000' },
      ],
    },
    mixed: {
      id: 'mixed',
      icon: '🔀',
      title: 'Karışık',
      desc: 'Maaş, burs veya ek gelirlerin bir arada olduğu esnek yapı',
      incomeTitle: 'Gelirlerin',
      primaryLabel: 'Ana Gelir Tutarı',
      primaryDefaultName: 'Ana Gelir',
      primaryPlaceholder: 'Örn: 35000',
      extraBtn: '+ Ek gelir / harçlık ekle',
      fixedHint: 'Düzenli sabit giderlerini seçip kabaca tutar girebilirsin.',
      fixedTemplates: [
        { key: 'rent', title: 'Kira / Yurt', categoryId: 'cat_kira', placeholder: 'Örn: 12000' },
        { key: 'bills', title: 'Faturalar', categoryId: 'cat_fatura', placeholder: 'Örn: 1800' },
        { key: 'transit', title: 'Ulaşım', categoryId: 'cat_ulasim', placeholder: 'Örn: 1200' },
      ],
    },
  };

  const SUB_PRESETS = [
    { templateId: 'tpl_spotify', name: 'Spotify', defaultAmount: 60, color: '#1db954', short: 'SP' },
    { templateId: 'tpl_netflix', name: 'Netflix', defaultAmount: 230, color: '#e50914', short: 'NF' },
    { templateId: 'tpl_youtube', name: 'YouTube Premium', defaultAmount: 80, color: '#ff0000', short: 'YT' },
    { templateId: 'tpl_icloud', name: 'iCloud+', defaultAmount: 40, color: '#0ea5e9', short: 'iC' },
    { templateId: 'tpl_prime', name: 'Amazon Prime', defaultAmount: 39, color: '#00a8e1', short: 'AP' },
    { templateId: 'tpl_chatgpt', name: 'ChatGPT Plus', defaultAmount: 720, color: '#10a37f', short: 'AI' },
    { templateId: 'tpl_disney', name: 'Disney+', defaultAmount: 165, color: '#113ccf', short: 'D+' },
    { templateId: 'tpl_gym', name: 'Spor Salonu', defaultAmount: 950, color: '#f97316', short: 'GY' },
  ];

  function getFlags() {
    let onboardingCompleted = false;
    let tourCompleted = false;
    try {
      const raw = global.localStorage.getItem(META_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          onboardingCompleted = Boolean(parsed.onboardingCompleted);
          tourCompleted = Boolean(parsed.tourCompleted);
        }
      }
      if (!onboardingCompleted && global.localStorage.getItem(LEGACY_DONE_KEY) === '1') {
        onboardingCompleted = true;
      }
    } catch (e) {
      // Depolama kısıtlıysa güvenli varsayılan
    }
    return { onboardingCompleted, tourCompleted };
  }

  function setFlags(partial) {
    const cur = getFlags();
    const next = {
      onboardingCompleted:
        partial && typeof partial.onboardingCompleted === 'boolean'
          ? partial.onboardingCompleted
          : cur.onboardingCompleted,
      tourCompleted:
        partial && typeof partial.tourCompleted === 'boolean'
          ? partial.tourCompleted
          : cur.tourCompleted,
    };
    try {
      global.localStorage.setItem(META_KEY, JSON.stringify(next));
      if (next.onboardingCompleted) {
        global.localStorage.setItem(LEGACY_DONE_KEY, '1');
      }
    } catch (e) {
      // Sessizce devam et
    }
    return next;
  }

  function hasExistingUserData(state) {
    if (!state) return false;
    if ((Number(state.singleIncomeTry) || 0) > 0) return true;
    if ((state.incomeItems || []).some((i) => i && (Number(i.amountTry) || 0) > 0)) return true;
    if ((state.expenses || []).length > 0) return true;
    if ((state.subscriptions || []).length > 0) return true;
    if ((state.debts || []).length > 0) return true;
    if ((state.accounts || []).length > 0) return true;
    if ((state.goals || []).length > 0) return true;
    if ((Number(state.buffer && state.buffer.balanceTry) || 0) > 0) return true;
    if ((state.periodHistory || []).length > 0) return true;
    return false;
  }

  function parseFlexibleAmount(raw) {
    let s = String(raw || '').trim().replace(/[₺$€\s]/g, '');
    if (!s) return 0;
    if (s.includes('.') && s.includes(',')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.includes(',')) {
      const p = s.split(',');
      s = p[1] && p[1].length <= 2 ? p[0].replace(/\./g, '') + '.' + p[1] : s.replace(/,/g, '');
    } else if (s.includes('.')) {
      const p = s.split('.');
      if (p[1] && p[1].length === 3 && p.length >= 2) s = s.replace(/\./g, '');
    }
    const n = parseFloat(s);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function formatLiveCurrency(amount, currency) {
    const val = Math.round((Number(amount) || 0) * 100) / 100;
    if (!(val > 0)) return '';
    const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₺';
    const numStr = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(val);
    return currency === 'TRY' ? `${numStr} ${sym}` : `${sym}${numStr}`;
  }

  function createDraft(defaultPayday) {
    return {
      step: 0, // 0: Karşılama, 1..5: Adımlar
      profileType: 'salary',
      payday: Math.min(31, Math.max(1, parseInt(defaultPayday, 10) || 15)),
      primaryIncomeRaw: '',
      extraIncomes: [], // [{ id, title, amountRaw, day }]
      fixedSelections: {}, // { [key]: { checked, title, amountRaw, categoryId } }
      debtsOpen: false,
      debts: [], // [{ id, title, debtType, remainingRaw, monthlyRaw }]
      selectedSubs: {}, // { [templateId]: { amountRaw } }
      startingBalanceType: 'bank', // 'bank' | 'cash'
      startingBalanceRaw: '',
      finishing: false,
    };
  }

  function ensureFixedForProfile(draft) {
    const prof = PROFILE_CONFIG[draft.profileType] || PROFILE_CONFIG.salary;
    const next = {};
    prof.fixedTemplates.forEach((tpl) => {
      const existing = draft.fixedSelections[tpl.key];
      next[tpl.key] = {
        checked: existing ? existing.checked : false,
        title: tpl.title,
        categoryId: tpl.categoryId,
        placeholder: tpl.placeholder,
        amountRaw: existing ? existing.amountRaw : '',
      };
    });
    draft.fixedSelections = next;
  }

  function buildPayloadFromDraft(draft) {
    const state = App.Store.getState();
    const cur = state.currency || 'TRY';
    const rates = state.rates || App.Defaults.DEFAULT_RATES;
    const prof = PROFILE_CONFIG[draft.profileType] || PROFILE_CONFIG.salary;
    const toTry = (raw) => {
      const v = parseFlexibleAmount(raw);
      return v > 0 ? Math.round(App.Utils.toTry(v, cur, rates) * 100) / 100 : 0;
    };

    const incomes = [];
    const primaryTry = toTry(draft.primaryIncomeRaw);
    if (primaryTry > 0) {
      incomes.push({
        title: prof.primaryDefaultName,
        amountTry: primaryTry,
        dayOfMonth: Math.min(31, Math.max(1, parseInt(draft.payday, 10) || 15)),
      });
    }
    draft.extraIncomes.forEach((row) => {
      const amt = toTry(row.amountRaw);
      if (amt > 0) {
        incomes.push({
          title: String(row.title || '').trim() || 'Ek Gelir',
          amountTry: amt,
          dayOfMonth: Math.min(31, Math.max(1, parseInt(row.day, 10) || draft.payday || 15)),
        });
      }
    });

    const fixedExpenses = [];
    Object.keys(draft.fixedSelections || {}).forEach((k) => {
      const row = draft.fixedSelections[k];
      if (!row || !row.checked) return;
      const amt = toTry(row.amountRaw);
      if (amt > 0) {
        fixedExpenses.push({
          title: row.title,
          categoryId: row.categoryId,
          amountTry: amt,
        });
      }
    });

    const debts = draft.debts
      .map((d) => ({
        title: String(d.title || '').trim() || 'Aktif Borç',
        debtType: d.debtType || 'credit_card',
        remainingTry: toTry(d.remainingRaw),
        monthlyPlannedTry: toTry(d.monthlyRaw),
      }))
      .filter((d) => d.remainingTry > 0);

    const subscriptions = [];
    SUB_PRESETS.forEach((preset) => {
      const sel = draft.selectedSubs[preset.templateId];
      if (!sel) return;
      const amt = toTry(sel.amountRaw);
      if (amt > 0) {
        subscriptions.push({
          templateId: preset.templateId,
          name: preset.name,
          amountTry: amt,
          color: preset.color,
          short: preset.short,
        });
      }
    });

    const startBalTry = toTry(draft.startingBalanceRaw);
    const startingAccount =
      startBalTry > 0
        ? {
            type: draft.startingBalanceType === 'cash' ? 'cash' : 'bank',
            name: draft.startingBalanceType === 'cash' ? 'Nakit Cüzdan' : 'Ana Banka Hesabı',
            balanceTry: startBalTry,
          }
        : null;

    return {
      profileType: draft.profileType,
      payday: Math.min(31, Math.max(1, parseInt(draft.payday, 10) || 15)),
      incomes,
      fixedExpenses,
      debts,
      subscriptions,
      startingAccount,
    };
  }

  function renderStepContent(root, close, opts) {
    const { escapeHtml, formatMoney } = App.Utils;
    const state = App.Store.getState();
    const cur = state.currency || 'TRY';
    const d = wizardState;
    const prof = PROFILE_CONFIG[d.profileType] || PROFILE_CONFIG.salary;
    const progressPct = d.step > 0 ? Math.round((d.step / 5) * 100) : 0;

    const progressHtml =
      d.step > 0
        ? `<div class="onb-progress-wrap" aria-label="Kurulum ilerlemesi">
            <div class="onb-progress-head">
              <span class="onb-step-pill">Adım ${d.step} / 5</span>
              <span class="onb-progress-pct">%${progressPct}</span>
            </div>
            <div class="onb-progress-track">
              <span class="onb-progress-fill" style="width:${progressPct}%;"></span>
            </div>
          </div>`
        : '';

    let bodyHtml = '';

    if (d.step === 0) {
      bodyHtml = `
        <div class="onb-welcome">
          <div class="onb-welcome-badge">🔒 %100 Cihaz İçi · Sıfır Sunucu</div>
          <h3 class="onb-welcome-title">Hazırsan başlayalım</h3>
          <p class="onb-welcome-desc">
            Verilerin yalnızca bu cihazda kalır, hiçbir sunucuya gitmez. Hazırsan 1 dakikada ekranını sana göre hazırlayalım mı?
          </p>
          <div class="onb-welcome-actions">
            <button type="button" id="onb-w-start" class="btn btn-primary btn-lg">✨ Hazırım, Başlayalım</button>
            <button type="button" id="onb-w-demo" class="btn btn-secondary">👀 Önce Demo ile Gez</button>
            <button type="button" id="onb-w-skip" class="tag-reset-btn onb-skip-link">Atla, Kendim Dolduracağım</button>
          </div>
        </div>
      `;
    } else if (d.step === 1) {
      const profiles = ['salary', 'student', 'freelance', 'mixed'].map((k) => PROFILE_CONFIG[k]);
      bodyHtml = `
        <div class="onb-step-head">
          <h3 class="onb-step-title">Durumun ne?</h3>
          <p class="onb-step-sub">Seçimine göre sonraki adımlardaki başlık ve önerileri sana göre uyarlayalım.</p>
        </div>
        <div class="onb-profile-grid" role="radiogroup" aria-label="Durum seçimi">
          ${profiles
            .map(
              (p) => `
            <button
              type="button"
              class="onb-profile-card ${d.profileType === p.id ? 'selected' : ''}"
              data-onb-profile="${p.id}"
              aria-pressed="${d.profileType === p.id ? 'true' : 'false'}"
            >
              <span class="onb-profile-ico" aria-hidden="true">${p.icon}</span>
              <span class="onb-profile-text">
                <strong>${escapeHtml(p.title)}</strong>
                <span>${escapeHtml(p.desc)}</span>
              </span>
            </button>
          `
            )
            .join('')}
        </div>
      `;
    } else if (d.step === 2) {
      const previewVal = formatLiveCurrency(parseFlexibleAmount(d.primaryIncomeRaw), cur);
      bodyHtml = `
        <div class="onb-step-head">
          <h3 class="onb-step-title">${escapeHtml(prof.incomeTitle)}</h3>
          <p class="onb-step-sub">Hiçbir alan zorunlu değil; kabaca bir tutar yazabilir veya bu adımı geçebilirsin.</p>
        </div>
        <div class="onb-form-card">
          <div class="form-grid cols-2">
            <div class="field">
              <label for="onb-primary-income">${escapeHtml(prof.primaryLabel)} (${cur})</label>
              <input
                id="onb-primary-income"
                class="input"
                type="text"
                inputmode="decimal"
                placeholder="${escapeHtml(prof.primaryPlaceholder)}"
                value="${escapeHtml(d.primaryIncomeRaw)}"
              />
              <span id="onb-primary-preview" class="onb-live-preview">${escapeHtml(previewVal)}</span>
            </div>
            <div class="field">
              <label for="onb-payday">Yatış Günü (1–31, isteğe bağlı)</label>
              <input
                id="onb-payday"
                class="input"
                type="number"
                min="1"
                max="31"
                value="${escapeHtml(d.payday)}"
              />
            </div>
          </div>
          <div id="onb-extra-incomes" class="onb-extra-list">
            ${d.extraIncomes
              .map(
                (row, idx) => `
              <div class="onb-extra-row" data-extra-inc-idx="${idx}">
                <input class="input" type="text" data-extra-field="title" placeholder="Örn: Ek iş / Burs" value="${escapeHtml(row.title)}" />
                <input class="input" type="text" inputmode="decimal" data-extra-field="amountRaw" placeholder="Tutar" value="${escapeHtml(row.amountRaw)}" />
                <input class="input onb-day-input" type="number" min="1" max="31" data-extra-field="day" placeholder="Gün" value="${escapeHtml(row.day)}" />
                <button type="button" class="btn-icon-sm onb-row-del" data-del-extra-inc="${idx}" aria-label="Satırı sil">×</button>
              </div>
            `
              )
              .join('')}
          </div>
          <button type="button" id="onb-add-extra-inc" class="btn btn-secondary btn-sm" style="align-self:flex-start;">
            ${escapeHtml(prof.extraBtn)}
          </button>
        </div>
      `;
    } else if (d.step === 3) {
      ensureFixedForProfile(d);
      const fixedKeys = Object.keys(d.fixedSelections);
      bodyHtml = `
        <div class="onb-step-head">
          <h3 class="onb-step-title">Temel sabitler & aktif borçlar</h3>
          <p class="onb-step-sub">${escapeHtml(prof.fixedHint)}</p>
        </div>
        <div class="onb-fixed-list">
          ${fixedKeys
            .map((key) => {
              const row = d.fixedSelections[key];
              return `
                <div class="onb-fixed-row ${row.checked ? 'is-checked' : ''}">
                  <label class="onb-check-label">
                    <input type="checkbox" data-fixed-chk="${key}" ${row.checked ? 'checked' : ''} />
                    <span>${escapeHtml(row.title)}</span>
                  </label>
                  ${
                    row.checked
                      ? `<input class="input onb-inline-amt" type="text" inputmode="decimal" data-fixed-amt="${key}" placeholder="${escapeHtml(row.placeholder || 'Tutar')}" value="${escapeHtml(row.amountRaw)}" />`
                      : '<span class="onb-muted-tag">Tekrarlayan</span>'
                  }
                </div>
              `;
            })
            .join('')}
        </div>

        <details class="onb-debt-accordion" ${d.debtsOpen || d.debts.length > 0 ? 'open' : ''}>
          <summary class="onb-debt-summary">
            <span>Aktif kredi veya kredi kartı borcun var mı?</span>
            <span class="plan-guide-chevron">Opsiyonel ▾</span>
          </summary>
          <div class="onb-debt-body">
            ${d.debts
              .map(
                (debt, idx) => `
              <div class="onb-debt-row" data-debt-idx="${idx}">
                <input class="input" type="text" data-debt-field="title" placeholder="Borç adı (ör. Kredi Kartı)" value="${escapeHtml(debt.title)}" />
                <select class="select" data-debt-field="debtType">
                  <option value="credit_card" ${debt.debtType === 'credit_card' ? 'selected' : ''}>Kredi Kartı</option>
                  <option value="loan" ${debt.debtType === 'loan' ? 'selected' : ''}>Kredi</option>
                  <option value="personal" ${debt.debtType === 'personal' ? 'selected' : ''}>Kişisel</option>
                </select>
                <input class="input" type="text" inputmode="decimal" data-debt-field="remainingRaw" placeholder="Kalan tutar" value="${escapeHtml(debt.remainingRaw)}" />
                <input class="input" type="text" inputmode="decimal" data-debt-field="monthlyRaw" placeholder="Aylık ödeme" value="${escapeHtml(debt.monthlyRaw)}" />
                <button type="button" class="btn-icon-sm onb-row-del" data-del-debt="${idx}" aria-label="Borcu sil">×</button>
              </div>
            `
              )
              .join('')}
            <button type="button" id="onb-add-debt" class="btn btn-secondary btn-sm" style="align-self:flex-start;">
              + Borç satırı ekle
            </button>
          </div>
        </details>
      `;
    } else if (d.step === 4) {
      bodyHtml = `
        <div class="onb-step-head">
          <h3 class="onb-step-title">Düzenli aboneliklerin</h3>
          <p class="onb-step-sub">Kullandıklarını seç; yanındaki tahmini aylık tutarı istediğin gibi düzenleyebilirsin.</p>
        </div>
        <div class="onb-subs-grid">
          ${SUB_PRESETS.map((sub) => {
            const sel = d.selectedSubs[sub.templateId];
            return `
              <div class="onb-sub-tile ${sel ? 'selected' : ''}">
                <button type="button" class="onb-sub-toggle" data-onb-sub="${sub.templateId}" aria-pressed="${sel ? 'true' : 'false'}">
                  <span class="onb-sub-badge" style="background:${escapeHtml(sub.color)};">${escapeHtml(sub.short)}</span>
                  <span class="onb-sub-name">${escapeHtml(sub.name)}</span>
                </button>
                ${
                  sel
                    ? `<input class="input onb-sub-amt" type="text" inputmode="decimal" data-onb-sub-amt="${sub.templateId}" aria-label="${escapeHtml(sub.name)} aylık tutar" value="${escapeHtml(sel.amountRaw)}" />`
                    : ''
                }
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (d.step === 5) {
      const payload = buildPayloadFromDraft(d);
      const totalIncTry = payload.incomes.reduce((s, i) => s + i.amountTry, 0);
      const totalFixedTry = payload.fixedExpenses.reduce((s, e) => s + e.amountTry, 0);
      const totalSubsTry = payload.subscriptions.reduce((s, x) => s + x.amountTry, 0);
      const totalDebtTry = payload.debts.reduce((s, x) => s + x.remainingTry, 0);
      const balPreview = formatLiveCurrency(parseFlexibleAmount(d.startingBalanceRaw), cur);

      const summaryParts = [];
      if (payload.incomes.length > 0) summaryParts.push(`${payload.incomes.length} gelir (${formatMoney(totalIncTry, state)})`);
      if (payload.fixedExpenses.length > 0) summaryParts.push(`${payload.fixedExpenses.length} sabit gider (${formatMoney(totalFixedTry, state)})`);
      if (payload.debts.length > 0) summaryParts.push(`${payload.debts.length} borç (${formatMoney(totalDebtTry, state)})`);
      if (payload.subscriptions.length > 0) summaryParts.push(`${payload.subscriptions.length} abonelik (${formatMoney(totalSubsTry, state)})`);
      if (payload.startingAccount) summaryParts.push(`Başlangıç: ${formatMoney(payload.startingAccount.balanceTry, state)}`);

      bodyHtml = `
        <div class="onb-step-head">
          <h3 class="onb-step-title">Mevcut nakit / banka bakiyen</h3>
          <p class="onb-step-sub">Şu an banka veya cüzdanında kabaca ne kadar nakit var? (Doldurursan Varlık & Kartlar'a başlangıç hesabı olarak eklenir.)</p>
        </div>
        <div class="onb-form-card">
          <div class="form-grid cols-2">
            <div class="field">
              <label for="onb-start-bal">Başlangıç Bakiyesi (${cur}, opsiyonel)</label>
              <input
                id="onb-start-bal"
                class="input"
                type="text"
                inputmode="decimal"
                placeholder="Örn: 25000"
                value="${escapeHtml(d.startingBalanceRaw)}"
              />
              <span id="onb-bal-preview" class="onb-live-preview">${escapeHtml(balPreview)}</span>
            </div>
            <div class="field">
              <label for="onb-start-type">Hesap Türü</label>
              <select id="onb-start-type" class="select">
                <option value="bank" ${d.startingBalanceType === 'bank' ? 'selected' : ''}>Vadesiz Banka Hesabı</option>
                <option value="cash" ${d.startingBalanceType === 'cash' ? 'selected' : ''}>Nakit Cüzdan</option>
              </select>
            </div>
          </div>
        </div>
        <div class="onb-summary-strip">
          <strong>Özet:</strong>
          <span>${summaryParts.length > 0 ? summaryParts.join(' · ') : 'Henüz tutar girilmedi — boş da başlayabilir, istediğin zaman ekleyebilirsin.'}</span>
        </div>
      `;
    }

    const footerHtml =
      d.step > 0
        ? `<div class="onb-footer">
            <button type="button" id="onb-btn-back" class="btn btn-secondary">← Geri</button>
            <div class="onb-footer-right">
              ${
                d.step < 5
                  ? `<button type="button" id="onb-btn-skip-step" class="tag-reset-btn">Bu adımı geç</button>
                     <button type="button" id="onb-btn-next" class="btn btn-primary">İleri →</button>`
                  : `<button type="button" id="onb-btn-finish" class="btn btn-primary">🚀 Ekranımı Hazırla</button>`
              }
            </div>
          </div>`
        : '';

    root.innerHTML = `<div class="onb-wizard">${progressHtml}${bodyHtml}${footerHtml}</div>`;

    // Olay bağlantıları
    if (d.step === 0) {
      root.querySelector('#onb-w-start').addEventListener('click', () => {
        d.step = 1;
        renderStepContent(root, close, opts);
      });
      root.querySelector('#onb-w-demo').addEventListener('click', () => {
        d.finishing = true;
        setFlags({ onboardingCompleted: true });
        close();
        if (App.Features.DemoMode) App.Features.DemoMode.enterDemoMode();
      });
      root.querySelector('#onb-w-skip').addEventListener('click', () => {
        d.finishing = true;
        setFlags({ onboardingCompleted: true });
        close();
      });
      return;
    }

    if (d.step === 1) {
      root.querySelectorAll('[data-onb-profile]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.profileType = btn.dataset.onbProfile;
          ensureFixedForProfile(d);
          renderStepContent(root, close, opts);
        });
      });
    } else if (d.step === 2) {
      const primEl = root.querySelector('#onb-primary-income');
      const prevEl = root.querySelector('#onb-primary-preview');
      const payEl = root.querySelector('#onb-payday');
      if (primEl) {
        primEl.addEventListener('input', () => {
          d.primaryIncomeRaw = primEl.value;
          if (prevEl) prevEl.textContent = formatLiveCurrency(parseFlexibleAmount(primEl.value), cur);
        });
      }
      if (payEl) {
        payEl.addEventListener('input', () => {
          const val = parseInt(payEl.value, 10);
          if (val >= 1 && val <= 31) d.payday = val;
        });
      }
      root.querySelectorAll('[data-extra-inc-idx]').forEach((rowEl) => {
        const idx = parseInt(rowEl.dataset.extraIncIdx, 10);
        rowEl.querySelectorAll('[data-extra-field]').forEach((inp) => {
          inp.addEventListener('input', () => {
            if (d.extraIncomes[idx]) d.extraIncomes[idx][inp.dataset.extraField] = inp.value;
          });
        });
      });
      root.querySelectorAll('[data-del-extra-inc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.extraIncomes.splice(parseInt(btn.dataset.delExtraInc, 10), 1);
          renderStepContent(root, close, opts);
        });
      });
      const addExtraBtn = root.querySelector('#onb-add-extra-inc');
      if (addExtraBtn) {
        addExtraBtn.addEventListener('click', () => {
          d.extraIncomes.push({
            id: App.Utils.createId('exi'),
            title: '',
            amountRaw: '',
            day: String(d.payday || 15),
          });
          renderStepContent(root, close, opts);
        });
      }
    } else if (d.step === 3) {
      root.querySelectorAll('[data-fixed-chk]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const key = chk.dataset.fixedChk;
          if (d.fixedSelections[key]) {
            d.fixedSelections[key].checked = chk.checked;
            renderStepContent(root, close, opts);
          }
        });
      });
      root.querySelectorAll('[data-fixed-amt]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const key = inp.dataset.fixedAmt;
          if (d.fixedSelections[key]) d.fixedSelections[key].amountRaw = inp.value;
        });
      });
      const debtAcc = root.querySelector('.onb-debt-accordion');
      if (debtAcc) {
        debtAcc.addEventListener('toggle', () => {
          d.debtsOpen = debtAcc.open;
        });
      }
      root.querySelectorAll('[data-debt-idx]').forEach((rowEl) => {
        const idx = parseInt(rowEl.dataset.debtIdx, 10);
        rowEl.querySelectorAll('[data-debt-field]').forEach((inp) => {
          const evt = inp.tagName === 'SELECT' ? 'change' : 'input';
          inp.addEventListener(evt, () => {
            if (d.debts[idx]) d.debts[idx][inp.dataset.debtField] = inp.value;
          });
        });
      });
      root.querySelectorAll('[data-del-debt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.debts.splice(parseInt(btn.dataset.delDebt, 10), 1);
          renderStepContent(root, close, opts);
        });
      });
      const addDebtBtn = root.querySelector('#onb-add-debt');
      if (addDebtBtn) {
        addDebtBtn.addEventListener('click', () => {
          d.debtsOpen = true;
          d.debts.push({
            id: App.Utils.createId('od'),
            title: '',
            debtType: 'credit_card',
            remainingRaw: '',
            monthlyRaw: '',
          });
          renderStepContent(root, close, opts);
        });
      }
    } else if (d.step === 4) {
      root.querySelectorAll('[data-onb-sub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tplId = btn.dataset.onbSub;
          if (d.selectedSubs[tplId]) {
            delete d.selectedSubs[tplId];
          } else {
            const preset = SUB_PRESETS.find((s) => s.templateId === tplId);
            d.selectedSubs[tplId] = { amountRaw: preset ? String(preset.defaultAmount) : '' };
          }
          renderStepContent(root, close, opts);
        });
      });
      root.querySelectorAll('[data-onb-sub-amt]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const tplId = inp.dataset.onbSubAmt;
          if (d.selectedSubs[tplId]) d.selectedSubs[tplId].amountRaw = inp.value;
        });
      });
    } else if (d.step === 5) {
      const balEl = root.querySelector('#onb-start-bal');
      const prevEl = root.querySelector('#onb-bal-preview');
      const typeEl = root.querySelector('#onb-start-type');
      const sumStrip = root.querySelector('.onb-summary-strip span');
      function refreshStep5Summary() {
        const curPayload = buildPayloadFromDraft(d);
        const parts = [];
        const tInc = curPayload.incomes.reduce((s, i) => s + i.amountTry, 0);
        const tFix = curPayload.fixedExpenses.reduce((s, e) => s + e.amountTry, 0);
        const tSub = curPayload.subscriptions.reduce((s, x) => s + x.amountTry, 0);
        const tDebt = curPayload.debts.reduce((s, x) => s + x.remainingTry, 0);
        if (curPayload.incomes.length > 0) parts.push(`${curPayload.incomes.length} gelir (${formatMoney(tInc, state)})`);
        if (curPayload.fixedExpenses.length > 0) parts.push(`${curPayload.fixedExpenses.length} sabit gider (${formatMoney(tFix, state)})`);
        if (curPayload.debts.length > 0) parts.push(`${curPayload.debts.length} borç (${formatMoney(tDebt, state)})`);
        if (curPayload.subscriptions.length > 0) parts.push(`${curPayload.subscriptions.length} abonelik (${formatMoney(tSub, state)})`);
        if (curPayload.startingAccount) parts.push(`Başlangıç: ${formatMoney(curPayload.startingAccount.balanceTry, state)}`);
        if (sumStrip) {
          sumStrip.textContent =
            parts.length > 0
              ? parts.join(' · ')
              : 'Henüz tutar girilmedi — boş da başlayabilir, istediğin zaman ekleyebilirsin.';
        }
      }
      if (balEl) {
        balEl.addEventListener('input', () => {
          d.startingBalanceRaw = balEl.value;
          if (prevEl) prevEl.textContent = formatLiveCurrency(parseFlexibleAmount(balEl.value), cur);
          refreshStep5Summary();
        });
      }
      if (typeEl) {
        typeEl.addEventListener('change', () => {
          d.startingBalanceType = typeEl.value;
          refreshStep5Summary();
        });
      }
    }

    const backBtn = root.querySelector('#onb-btn-back');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        d.step = Math.max(0, d.step - 1);
        renderStepContent(root, close, opts);
      });
    }

    const skipStepBtn = root.querySelector('#onb-btn-skip-step');
    if (skipStepBtn) {
      skipStepBtn.addEventListener('click', () => {
        d.step = Math.min(5, d.step + 1);
        renderStepContent(root, close, opts);
      });
    }

    const nextBtn = root.querySelector('#onb-btn-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        d.step = Math.min(5, d.step + 1);
        renderStepContent(root, close, opts);
      });
    }

    const finishBtn = root.querySelector('#onb-btn-finish');
    if (finishBtn) {
      finishBtn.addEventListener('click', () => {
        d.finishing = true;
        const payload = buildPayloadFromDraft(d);
        const hasAnyData =
          payload.incomes.length > 0 ||
          payload.fixedExpenses.length > 0 ||
          payload.debts.length > 0 ||
          payload.subscriptions.length > 0 ||
          Boolean(payload.startingAccount);

        if (hasAnyData && App.Store.applyOnboardingWizard) {
          App.Store.applyOnboardingWizard(payload);
        }
        setFlags({ onboardingCompleted: true });
        close();

        if (typeof navigateTabFn === 'function') {
          navigateTabFn('overview', 'overview');
        }
        App.UI.showToast(
          hasAnyData ? 'Ekranın hazırlandı! Hoş geldin.' : 'Kurulum tamamlandı, hoş geldin!'
        );

        const isDemo = Boolean(App.Features.DemoMode && App.Features.DemoMode.isDemoMode());
        if (!isDemo && !getFlags().tourCompleted && App.Features.GuidedTour) {
          setTimeout(() => {
            App.Features.GuidedTour.showTourOffer();
          }, 180);
        }
      });
    }
  }

  function openWizard(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const state = App.Store.getState();
    wizardState = createDraft(state.payday || 15);
    ensureFixedForProfile(wizardState);

    App.UI.openModal(
      'Denkva · Kurulum',
      '<div id="onboarding-wizard-mount"></div>',
      (root, close) => {
        const mount = root.querySelector('#onboarding-wizard-mount');
        renderStepContent(mount, close, opts);
      },
      {
        wide: true,
        onClose: () => {
          if (opts.fromAuto && wizardState && !wizardState.finishing) {
            setFlags({ onboardingCompleted: true });
          }
          wizardState = null;
        },
      }
    );
  }

  function maybeAutoOpen() {
    const isDemo = Boolean(App.Features.DemoMode && App.Features.DemoMode.isDemoMode());
    if (isDemo) return false;

    const state = App.Store.getState();
    if (hasExistingUserData(state)) {
      if (!getFlags().onboardingCompleted) {
        setFlags({ onboardingCompleted: true });
      }
      return false;
    }

    if (getFlags().onboardingCompleted) return false;

    openWizard({ fromAuto: true });
    return true;
  }

  function initOnboardingWizard(ctx) {
    if (ctx && typeof ctx.navigateTab === 'function') {
      navigateTabFn = ctx.navigateTab;
    }
  }

  App.Features = App.Features || {};
  App.Features.OnboardingWizard = {
    initOnboardingWizard,
    getFlags,
    setFlags,
    hasExistingUserData,
    openWizard,
    maybeAutoOpen,
  };
})(window);
