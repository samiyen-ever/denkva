/* ==========================================================================
   MaaşAkışı - Faz 5: BYOK Yapay Zeka Asistan Çekmecesi (Yerel Fallback + Toplu Onay)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  let drawerResponse = '';
  let drawerResponseSource = ''; // 'ai' | 'local'
  let drawerNotice = '';
  let drawerBatchCandidates = []; // Toplu onay listesi adayları
  let drawerLoading = false;
  let drawerDraft = '';
  let drawerShowKey = false;

  const DRAWER_DEFAULT_MODELS = {
    gemini: 'gemini-2.5-flash',
    openai: 'gpt-4o-mini',
    custom: 'gpt-4o-mini',
  };

  function openAiDrawer(onGoSettings) {
    const backdrop = document.getElementById('ai-drawer-backdrop');
    if (!backdrop) return;
    backdrop.classList.remove('hidden');
    renderAiDrawerBody(onGoSettings);
  }

  function closeAiDrawer() {
    const backdrop = document.getElementById('ai-drawer-backdrop');
    if (backdrop) backdrop.classList.add('hidden');
  }

  // Yerel (çevrimdışı) akıllı bütçe özeti & tasarruf önerisi motoru
  function buildLocalFallbackReply(mode, userInput, state) {
    const snap = App.Hub.getSnapshot();
    const { formatMoney } = App.Utils;
    const { payments, health, dailySafeLimitTry, bufferBalanceTry, timeline, incomeTotals, debtsSummary, goalsSummary, netWorthSummary, accountsSummary, receivablesSummary, categoryLimitsSummary, priceHikes } = snap;
    const dip = timeline.cashDipPoint;
    const nextOut = timeline.events.find((e) => e.type !== 'income');
    const lastRep = (state.periodHistory && state.periodHistory[0]) || null;

    if (mode === 'savings') {
      const keyfiExps = state.expenses.filter((e) => e.tagId === 'tag_keyfi');
      const keyfiTry = keyfiExps.reduce((s, e) => s + (Number(e.amountTry) || 0), 0);
      const leakThreshold = Number(state.leakThresholdTry) || 250;
      const smallExps = state.expenses.filter(
        (e) => (Number(e.amountTry) || 0) > 0 && (Number(e.amountTry) || 0) <= leakThreshold
      );
      const smallTry = smallExps.reduce((s, e) => s + (Number(e.amountTry) || 0), 0);

      // En sık küçük harcama
      const freqMap = {};
      smallExps.forEach((e) => {
        const k = (e.title || 'Harcama').trim();
        freqMap[k] = (freqMap[k] || 0) + (Number(e.amountTry) || 0);
      });
      const topSmall = Object.entries(freqMap).sort((a, b) => b[1] - a[1])[0];

      const tips = [];
      if (keyfiTry > 0) {
        const cut25 = Math.round(keyfiTry * 0.25);
        tips.push(
          `• Keyfi Hamlesi: Bu dönem "Keyfi" etiketli harcamalar ${formatMoney(keyfiTry, state)}. Sadece %25 azaltırsan ${formatMoney(cut25, state)} doğrudan Tampon Kavanozuna kalır.`
        );
      }
      if (smallTry > 0) {
        tips.push(
          `• Sızıntı Odağı: Eşik altındaki ${smallExps.length} küçük harcama toplam ${formatMoney(smallTry, state)} etti${topSmall ? ` (en yüksek: ${topSmall[0]} — ${formatMoney(topSmall[1], state)})` : ''}. Haftada 1-2 tekrar kısarak hızlı nefes alabilirsin.`
        );
      }
      if (lastRep) {
        tips.push(
          `• Arşiv Kıyas (${lastRep.label}): Geçen dönem keyfi oranı %${lastRep.discretionaryPct || 0}, en baskın kategori "${lastRep.topCategoryName || 'Belirtilmedi'}" idi. Bu dönem aynı kalemi baştan sınırlamak en yüksek etkiyi verir.`
        );
      }
      if (debtsSummary && debtsSummary.activeCount > 0) {
        const estTxt = debtsSummary.estimatedMonths ? ` (~${debtsSummary.estimatedMonths} ay)` : '';
        const st = debtsSummary.strategy;
        const stratTxt =
          st && st.snowball.solvable && st.avalanche.solvable
            ? ` Kartopu ile ${st.snowball.months} ay, Çığ ile ${st.avalanche.months} ay; tüm borçlar bitince aylık +${formatMoney(st.freedMonthlyTry, state)} nakit açılır.`
            : '';
        tips.push(
          `• Borç Önceliği (${debtsSummary.activeCount} aktif borç): Toplam kalan ${formatMoney(debtsSummary.totalRemainingTry, state)}, aylık planlanan ${formatMoney(debtsSummary.monthlyPlannedTry, state)}${estTxt}.${stratTxt}`
        );
      }
      if (priceHikes && priceHikes.count > 0) {
        const topHike = priceHikes.items[0];
        tips.push(
          `• Zam Dedektörü (${priceHikes.count} kalem): Aylık toplam +${formatMoney(priceHikes.totalMonthlyImpactTry, state)} ek yük oluştu (en yüksek: ${topHike.title} +%${topHike.pct}). Kullanmadığın abonelikleri gözden geçirebilirsin.`
        );
      }
      if (categoryLimitsSummary && (categoryLimitsSummary.exceededCount > 0 || categoryLimitsSummary.warningCount > 0)) {
        const risky = categoryLimitsSummary.items
          .filter((l) => l.status !== 'ok')
          .slice(0, 2)
          .map((l) => `${l.name} (%${l.pct})`)
          .join(', ');
        tips.push(
          `• Dijital Zarf Uyarısı: ${risky} kategorilerinde aylık limit sınırındasın veya aştın; kalan ${categoryLimitsSummary.monthDaysLeft} günde bu kalemleri yavaşlatmak bütçeyi korur.`
        );
      }
      if (tips.length === 0) {
        tips.push(
          `• Temiz Görünüm: Belirgin bir sızıntı veya yüksek keyfi harcama tespit edilmedi. Serbest bakiyenden (${formatMoney(Math.max(0, payments.freeCashAfterUpcomingTry), state)}) küçük bir payı Tampon'a ayırabilirsin.`
        );
      }
      return tips.join('\n');
    }

    // Genel bütçe sohbeti / dönem değerlendirmesi yerel özeti
    const lines = [
      `• Anlık Durum (${health.badge}): Eldeki fiili nakit ${formatMoney(payments.cashOnHandTry, state)}, sıradaki ödemeler (-${formatMoney(payments.upcomingTry, state)}) sonrası kalan esneklik ${formatMoney(payments.freeCashAfterUpcomingTry, state)}.`,
      `• Günlük Tempo: Dönemin bitmesine ${health.cycle.daysLeft} gün var; günlük güvenli limitin ${formatMoney(dailySafeLimitTry, state)}.`,
    ];

    if (nextOut) {
      lines.push(
        `• Yaklaşan Ödeme: ${nextOut.dateLabel} tarihinde ${nextOut.title} (${formatMoney(nextOut.amountTry, state)}).`
      );
    }
    if (dip) {
      lines.push(
        `• Nakit Dip Noktası: ${dip.dateLabel} tarihinde en düşük ${formatMoney(dip.minBalanceTry, state)} seviyesi bekleniyor. ${dip.adviceText}`
      );
    }
    if (incomeTotals.expectedTry > 0) {
      lines.push(
        `• Beklenen Gelir: Henüz alınmamış +${formatMoney(incomeTotals.expectedTry, state)} mevcut (fiili cüzdana dahil değil).`
      );
    }
    if (bufferBalanceTry > 0) {
      lines.push(`• Tampon Güvencesi: Kıt günler kavanozunda ${formatMoney(bufferBalanceTry, state)} hazır bekliyor.`);
    }
    if (debtsSummary && debtsSummary.activeCount > 0) {
      const estTxt = debtsSummary.estimatedMonths ? ` (tahmini ~${debtsSummary.estimatedMonths} ay)` : '';
      const st = debtsSummary.strategy;
      const stratPart =
        st && st.snowball.solvable && st.avalanche.solvable
          ? ` Strateji: Kartopu ${st.snowball.months} ay, Çığ ${st.avalanche.months} ay (+${formatMoney(st.freedMonthlyTry, state)}/ay açılır).`
          : '';
      lines.push(
        `• Aktif Borçlar (${debtsSummary.activeCount} kayıt): Toplam kalan ${formatMoney(debtsSummary.totalRemainingTry, state)} · Aylık planlanan ödeme ${formatMoney(debtsSummary.monthlyPlannedTry, state)}${estTxt}.${stratPart}`
      );
    }
    if (goalsSummary && goalsSummary.count > 0) {
      lines.push(
        `• Hedef Kavanozları (${goalsSummary.count} hedef): ${formatMoney(goalsSummary.totalSavedTry, state)} / ${formatMoney(goalsSummary.totalTargetTry, state)} (%${goalsSummary.overallPct}).`
      );
    }
    if (netWorthSummary && (accountsSummary.count > 0 || receivablesSummary.openCount > 0)) {
      const alloc = netWorthSummary.allocation;
      const allocTxt = alloc.total > 0 ? ` (TL %${alloc.tryPct}, Döviz %${alloc.fxPct}, Altın %${alloc.goldPct})` : '';
      const pendingPart =
        netWorthSummary.pendingReceivablesTry > 0
          ? `; ayrıca tahsil edilmeyi bekleyen ${formatMoney(netWorthSummary.pendingReceivablesTry, state)} alacak var (${receivablesSummary.openCount} kayıt, eldeki varlıklara dahil değil)`
          : '';
      lines.push(
        `• Net Servet: ${formatMoney(netWorthSummary.netWorthTry, state)} (Eldeki Varlıklar ${formatMoney(netWorthSummary.totalAssetsTry, state)} − Borçlar ${formatMoney(netWorthSummary.totalLiabilitiesTry, state)})${allocTxt}${pendingPart}.`
      );
      if (accountsSummary.creditCardAccounts.length > 0 && netWorthSummary.creditCardDebtsTry > 0) {
        const futTry = accountsSummary.creditCardFutureInstallmentsTry || 0;
        const futTxt =
          futTry > 0
            ? ` (Dönem borcu ${formatMoney(accountsSummary.creditCardCurrentDebtsTry || 0, state)} + gelecek taksit blokesi ${formatMoney(futTry, state)})`
            : '';
        lines.push(
          `• Kredi Kartı Yükümlülüğü (${accountsSummary.creditCardAccounts.length} kart): ${formatMoney(netWorthSummary.creditCardDebtsTry, state)}${futTxt} · Son ödeme günleri yalnızca dönem borcuyla Bugün & Yaklaşanlar radarına yansıtıldı.`
        );
      }
    }
    if (categoryLimitsSummary && categoryLimitsSummary.count > 0) {
      const risky = categoryLimitsSummary.items.filter((l) => l.status !== 'ok');
      if (risky.length > 0) {
        lines.push(
          `• Kategori Limitleri: ${risky
            .slice(0, 3)
            .map((l) => `${l.name} %${l.pct}${l.status === 'exceeded' ? ' (aşıldı)' : ''}`)
            .join(', ')}.`
        );
      }
    }
    if (priceHikes && priceHikes.count > 0) {
      lines.push(
        `• Zam Dedektörü: ${priceHikes.count} kalemde zam yakalandı (aylık toplam +${formatMoney(priceHikes.totalMonthlyImpactTry, state)} etki).`
      );
    }
    if (snap.inflationPulse) {
      const risers = snap.inflationPulse.topRisers.map((r) => `${r.name} +%${r.pct}`).join(', ');
      lines.push(
        `• Kişisel Enflasyon Nabzı: Harcama sepetin önceki dönemlere göre ${snap.inflationPulse.overallPct >= 0 ? '+' : ''}%${snap.inflationPulse.overallPct}${risers ? ` (${risers})` : ''}.`
      );
    }
    if (snap.laborInfo && snap.laborInfo.active) {
      lines.push(
        `• Emek Saati Değeri: Saatlik net emeğin ${formatMoney(snap.laborInfo.hourlyNetTry, state)}/sa (${snap.laborInfo.monthlyHours} saat/ay).`
      );
    }

    return lines.join('\n');
  }

  // Yerel çok satırlı metin / SMS / ekstre ayrıştırıcı (çevrimdışı fallback)
  function parseBatchTextLocally(rawText, state) {
    const todayIso = App.Utils.getTodayIso();
    const currentYear = new Date().getFullYear();
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const candidates = [];
    const numRegex = /(?:(₺|\$|€)\s*([0-9][0-9.,]*)|([0-9][0-9.,]*)\s*(TL|TRY|₺|USD|\$|EUR|€)?)/gi;

    lines.forEach((line) => {
      const isIncome = line.startsWith('+') || /\b(maaş|maas|gelir|havale geldi|eft geldi|iade|prim|bonus)\b/i.test(line);

      // Tarih varsa (GG.AA veya GG/AA) ayıkla
      let parsedDate = todayIso;
      const dateMatch = line.match(/\b(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?\b/);
      if (dateMatch) {
        const dd = String(Math.min(31, Math.max(1, parseInt(dateMatch[1], 10)))).padStart(2, '0');
        const mm = String(Math.min(12, Math.max(1, parseInt(dateMatch[2], 10)))).padStart(2, '0');
        const yyRaw = dateMatch[3] ? parseInt(dateMatch[3], 10) : currentYear;
        const yyyy = yyRaw < 100 ? 2000 + yyRaw : yyRaw;
        parsedDate = `${yyyy}-${mm}-${dd}`;
      }

      const cleanForNum = dateMatch ? line.replace(dateMatch[0], ' ') : line;
      numRegex.lastIndex = 0;
      let bestMatch = null;
      let m;
      while ((m = numRegex.exec(cleanForNum)) !== null) {
        const rawNum = m[2] || m[3];
        if (!rawNum) continue;
        let s = rawNum.trim();
        if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
        else if (s.includes(',')) {
          const p = s.split(',');
          s = p[1] && p[1].length <= 2 ? p[0].replace(/\./g, '') + '.' + p[1] : s.replace(/,/g, '');
        } else if (s.includes('.')) {
          const p = s.split('.');
          if (p[1] && p[1].length === 3) s = s.replace(/\./g, '');
        }
        const val = parseFloat(s);
        if (val > 0) {
          bestMatch = { val, sym: (m[1] || m[4] || '').toUpperCase(), full: m[0] };
          break;
        }
      }
      if (!bestMatch) return;

      let curr = state.currency || 'TRY';
      if (bestMatch.sym === 'TL' || bestMatch.sym === 'TRY' || bestMatch.sym === '₺') curr = 'TRY';
      else if (bestMatch.sym === '$' || bestMatch.sym === 'USD') curr = 'USD';
      else if (bestMatch.sym === '€' || bestMatch.sym === 'EUR') curr = 'EUR';

      const amountTry = App.Utils.toTry(bestMatch.val, curr, state.rates);

      const titleCleaned = cleanForNum
        .replace(bestMatch.full, ' ')
        .replace(/^[+-]\s*/, '')
        .replace(/\b(tarihinde|işyerinde|isyerinde|harcama|yapıldı|yapildi|tutarında|tutarinda|kartınızla|tl|try|usd|eur)\b/gi, ' ')
        .replace(/[:;,*]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const title = titleCleaned
        ? titleCleaned.charAt(0).toUpperCase() + titleCleaned.slice(1, 38)
        : isIncome
        ? 'Ayıklanan Gelir'
        : 'Ayıklanan Harcama';

      const lower = line.toLowerCase();
      let tagId = '';
      if (/kira|fatura|elektrik|su|doğalgaz|market|eczane/.test(lower)) tagId = 'tag_zorunlu';
      else if (/kahve|restoran|sinema|kafe|konser|tatil/.test(lower)) tagId = 'tag_keyfi';
      else if (/birikim|abonelik|plan|taksit/.test(lower)) tagId = 'tag_planli';

      const guessedCat =
        !isIncome && App.Features.QuickEntryBar && App.Features.QuickEntryBar.guessCategoryId
          ? App.Features.QuickEntryBar.guessCategoryId(title, state.categories)
          : (state.categories.find((c) => c.id === 'cat_diger') || state.categories[0]).id;

      candidates.push({
        selected: true,
        kind: isIncome ? 'income' : 'expense',
        title,
        amountTry,
        categoryId: isIncome ? '' : guessedCat,
        date: parsedDate,
        status: isIncome ? 'received' : 'paid',
        tagId,
      });
    });

    return candidates;
  }

  function renderAiDrawerBody(onGoSettings) {
    const body = document.getElementById('ai-drawer-body');
    const statusSlot = document.getElementById('ai-drawer-status');
    if (!body) return;

    const state = App.Store.getState();
    const { escapeHtml, formatMoney, toTry } = App.Utils;
    const cfg = state.aiConfig || App.Defaults.createInitialState().aiConfig;
    const hasKey = Boolean((cfg.apiKey || '').trim());
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;

    if (statusSlot) {
      statusSlot.innerHTML = `<span class="health-pill ${hasKey ? 'good' : 'empty'}">${
        hasKey ? 'BYOK Bağlı' : 'Yerel Mod'
      }</span>`;
    }

    const snapForDrawer = App.Hub.getSnapshot();
    const hasActiveDebts = Boolean(snapForDrawer.debtsSummary && snapForDrawer.debtsSummary.activeCount > 0);
    const quickPrompts = [
      'Kalan esnekliğim ve dip noktam ne durumda?',
      'Yaklaşan ödemeler için risk var mı?',
      `Bu ay 2.000 ${currencyMeta.symbol} ekstra harcasam ne olur?`,
    ];
    if (hasActiveDebts) {
      quickPrompts.push('Borçlarım bütçemi nasıl etkiliyor?');
    }

    const configAccordionHtml = `
      <details class="plan-guide-card" style="margin-top:0;">
        <summary class="plan-guide-summary" style="padding:10px 12px; font-size:0.82rem;">
          <span>🔑 API Anahtarı & Gizlilik (${hasKey ? 'Bağlı' : 'Yerel Mod'})</span>
          <span class="plan-guide-chevron">Ayarla ▾</span>
        </summary>
        <div class="plan-guide-body" style="padding:0 12px 12px;">
          <div class="ai-privacy-box" style="font-size:0.75rem;">
            <strong>Gizlilik & Güvenlik:</strong> API anahtarınız <strong>yalnızca yerel tarayıcınızda (localStorage)</strong> tutulur; hiçbir aracı sunucuya kaydedilmez. Anahtar girilmemişse tüm özet, toplu ayıklama ve tasarruf önerileri <strong>%100 yerel</strong> çalışır. API anahtarı ekleyince Hızlı Giriş'te <strong>📷 Fiş/Dekont Okuyucu</strong> da otomatik açılır.
          </div>
          <form id="dr-ai-cfg-form" class="form-grid" style="gap:8px;">
            <div class="form-grid cols-2">
              <div class="field">
                <label for="dr-ai-prov">Servis</label>
                <select id="dr-ai-prov" class="select" style="height:36px;">
                  <option value="gemini" ${cfg.provider === 'gemini' ? 'selected' : ''}>Google Gemini</option>
                  <option value="openai" ${cfg.provider === 'openai' ? 'selected' : ''}>OpenAI (ChatGPT)</option>
                  <option value="custom" ${cfg.provider === 'custom' ? 'selected' : ''}>Özel Uç Nokta</option>
                </select>
              </div>
              <div class="field">
                <label for="dr-ai-model">Model</label>
                <input id="dr-ai-model" class="input" style="height:36px;" type="text" value="${escapeHtml(cfg.model || DRAWER_DEFAULT_MODELS[cfg.provider] || '')}" />
              </div>
            </div>
            <div id="dr-ai-custom-wrap" class="field" style="${cfg.provider === 'custom' ? '' : 'display:none;'}">
              <label for="dr-ai-url">Özel Endpoint URL</label>
              <input id="dr-ai-url" class="input" style="height:36px;" type="url" value="${escapeHtml(cfg.customEndpoint || '')}" placeholder="https://.../v1/chat/completions" />
            </div>
            <div class="field">
              <label for="dr-ai-key">API Anahtarı</label>
              <div class="ai-key-row">
                <input id="dr-ai-key" class="input" style="height:36px;" type="${drawerShowKey ? 'text' : 'password'}" value="${escapeHtml(cfg.apiKey || '')}" placeholder="Anahtarınızı yapıştırın" autocomplete="off" />
                <button type="button" id="dr-toggle-vis" class="btn btn-secondary btn-sm">${drawerShowKey ? 'Gizle' : 'Göster'}</button>
              </div>
            </div>
            <div style="display:flex; justify-content:space-between; gap:8px;">
              <button type="button" id="dr-clear-key" class="btn btn-danger-soft btn-sm" ${hasKey ? '' : 'disabled style="opacity:0.5;"'}>Sil</button>
              <button type="submit" class="btn btn-primary btn-sm">Kaydet</button>
            </div>
          </form>
        </div>
      </details>
    `;

    // Toplu Onay Listesi (Doğrudan kaydetmeden önce düzenle & onayla)
    const selectedCount = drawerBatchCandidates.filter((c) => c.selected).length;
    const batchConfirmHtml =
      drawerBatchCandidates.length > 0
        ? `<div class="ai-batch-box">
            <div class="ai-response-head" style="margin-bottom:8px;">
              <strong>Onay Listesi (${drawerBatchCandidates.length} aday)</strong>
              <button type="button" id="dr-batch-cancel" class="tag-reset-btn">Vazgeç</button>
            </div>
            <div class="list-stack">
              ${drawerBatchCandidates
                .map(
                  (c, idx) => `
                <div class="ai-batch-row" data-batch-idx="${idx}">
                  <div class="ai-batch-top">
                    <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
                      <input type="checkbox" class="b-chk" ${c.selected ? 'checked' : ''} />
                      <span class="sub-badge ${c.kind === 'income' ? '' : 'soon'}">${c.kind === 'income' ? 'Gelir' : 'Gider'}</span>
                    </label>
                    <input type="text" class="input b-title" style="height:30px; flex:1; min-width:110px; font-size:0.8rem;" value="${escapeHtml(c.title)}" />
                    <strong class="item-amount ${c.kind === 'income' ? 'income' : 'expense'}" style="font-size:0.84rem;">
                      ${c.kind === 'income' ? '+' : '-'}${formatMoney(c.amountTry, state)}
                    </strong>
                  </div>
                  <div class="ai-batch-controls">
                    <input type="date" class="input b-date" style="height:28px; font-size:0.74rem; width:auto;" value="${escapeHtml(c.date)}" />
                    <select class="select b-status" style="height:28px; font-size:0.74rem; width:auto;">
                      ${
                        c.kind === 'income'
                          ? `<option value="received" ${c.status === 'received' ? 'selected' : ''}>Alındı</option>
                             <option value="expected" ${c.status === 'expected' ? 'selected' : ''}>Bekleniyor</option>`
                          : `<option value="paid" ${c.status === 'paid' ? 'selected' : ''}>Ödendi</option>
                             <option value="upcoming" ${c.status === 'upcoming' ? 'selected' : ''}>Sıradaki</option>`
                      }
                    </select>
                    ${
                      c.kind === 'expense'
                        ? `<select class="select b-cat" style="height:28px; font-size:0.74rem; width:auto;">
                            ${state.categories
                              .map(
                                (cat) =>
                                  `<option value="${cat.id}" ${c.categoryId === cat.id ? 'selected' : ''}>${escapeHtml(cat.name)}</option>`
                              )
                              .join('')}
                          </select>
                          <select class="select b-tag" style="height:28px; font-size:0.74rem; width:auto;">
                            <option value="" ${!c.tagId ? 'selected' : ''}>Etiket yok</option>
                            <option value="tag_planli" ${c.tagId === 'tag_planli' ? 'selected' : ''}>Planlı</option>
                            <option value="tag_keyfi" ${c.tagId === 'tag_keyfi' ? 'selected' : ''}>Keyfi</option>
                            <option value="tag_zorunlu" ${c.tagId === 'tag_zorunlu' ? 'selected' : ''}>Zorunlu</option>
                          </select>`
                        : ''
                    }
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
            <button type="button" id="dr-batch-save" class="btn btn-primary btn-sm" style="width:100%; margin-top:10px;" ${selectedCount === 0 ? 'disabled' : ''}>
              Seçilenleri Kaydet (${selectedCount} kalem)
            </button>
          </div>`
        : '';

    body.innerHTML = `
      ${configAccordionHtml}

      <div>
        <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); margin-bottom:6px;">
          Hızlı Sorular
        </div>
        <div class="ai-quick-prompts">
          ${quickPrompts
            .map(
              (q, i) =>
                `<button type="button" class="chip" data-quick-prompt="${i}">${escapeHtml(q)}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="field">
        <label for="drawer-prompt-input">Bütçe Sorusu veya Çok Satırlı SMS / Ekstre Metni</label>
        <textarea
          id="drawer-prompt-input"
          class="input"
          rows="4"
          style="height:auto; min-height:108px; padding:10px 12px; line-height:1.45; resize:vertical;"
          placeholder="Soru sorun veya ekstre satırları yapıştırın:&#10;18.12 Migros 450 TL&#10;Kahve 95 TL&#10;+Ek iş 2500 TL"
        >${escapeHtml(drawerDraft)}</textarea>
      </div>

      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" id="dr-ask-btn" class="btn btn-primary btn-sm" ${drawerLoading ? 'disabled' : ''}>
          ${drawerLoading ? 'Hazırlanıyor...' : 'Sor / Özetle'}
        </button>
        <button type="button" id="dr-savings-btn" class="btn btn-secondary btn-sm" ${drawerLoading ? 'disabled' : ''}>
          Tasarruf & Sızıntı
        </button>
        <button type="button" id="dr-extract-btn" class="btn btn-secondary btn-sm" ${drawerLoading ? 'disabled' : ''}>
          Toplu Ayıkla
        </button>
      </div>

      ${
        drawerNotice
          ? `<div class="hint-text" style="padding:7px 10px; border-radius:8px; background:var(--bg-surface-alt); border:1px solid var(--border-subtle);">
              ${escapeHtml(drawerNotice)}
            </div>`
          : ''
      }

      ${batchConfirmHtml}

      ${
        drawerResponse
          ? `<div class="ai-response-box">
              <div class="ai-response-head">
                <strong>${drawerResponseSource === 'ai' ? '✨ Yapay Zeka Yanıtı' : '⚡ Yerel Özet (Çevrimdışı)'}</strong>
                <button type="button" id="dr-clear-resp" class="tag-reset-btn">Temizle</button>
              </div>
              <div class="ai-response-body">${escapeHtml(drawerResponse).replace(/\n/g, '<br />')}</div>
            </div>`
          : ''
      }
    `;

    // API ayar form olayları
    const provSel = body.querySelector('#dr-ai-prov');
    const modelInp = body.querySelector('#dr-ai-model');
    const customWrap = body.querySelector('#dr-ai-custom-wrap');

    provSel.addEventListener('change', () => {
      const p = provSel.value;
      customWrap.style.display = p === 'custom' ? '' : 'none';
      modelInp.value = DRAWER_DEFAULT_MODELS[p] || '';
    });

    body.querySelector('#dr-toggle-vis').addEventListener('click', () => {
      drawerShowKey = !drawerShowKey;
      renderAiDrawerBody(onGoSettings);
    });

    body.querySelector('#dr-clear-key').addEventListener('click', () => {
      App.Store.clearAiKey();
      drawerNotice = 'API anahtarı silindi; yerel modda devam ediliyor.';
      App.UI.showToast('API anahtarı silindi.');
      renderAiDrawerBody(onGoSettings);
    });

    body.querySelector('#dr-ai-cfg-form').addEventListener('submit', (e) => {
      e.preventDefault();
      App.Store.updateAiConfig({
        provider: provSel.value,
        model: modelInp.value.trim() || DRAWER_DEFAULT_MODELS[provSel.value],
        customEndpoint: body.querySelector('#dr-ai-url').value.trim(),
        apiKey: body.querySelector('#dr-ai-key').value.trim(),
      });
      drawerNotice = '';
      App.UI.showToast('AI bağlantısı kaydedildi.');
      renderAiDrawerBody(onGoSettings);
    });

    const promptInp = body.querySelector('#drawer-prompt-input');
    promptInp.addEventListener('input', () => {
      drawerDraft = promptInp.value;
    });

    body.querySelectorAll('[data-quick-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => {
        drawerDraft = quickPrompts[Number(chip.dataset.quickPrompt)] || '';
        promptInp.value = drawerDraft;
        runDrawerAction('ask');
      });
    });

    async function runDrawerAction(mode) {
      const latest = App.Store.getState();
      const activeCfg = latest.aiConfig || cfg;
      const keyPresent = Boolean((activeCfg.apiKey || '').trim());
      const textInput = promptInp.value.trim();

      if (mode === 'extract' && !textInput) {
        App.UI.showToast('Önce ayıklanacak SMS veya ekstre satırlarını yapıştırın.');
        return;
      }

      drawerLoading = true;
      drawerNotice = '';
      drawerBatchCandidates = [];
      renderAiDrawerBody(onGoSettings);

      try {
        // Anahtar yoksa doğrudan yerel akıllı fallback çalıştır
        if (!keyPresent) {
          if (mode === 'extract') {
            drawerBatchCandidates = parseBatchTextLocally(textInput, latest);
            drawerNotice =
              drawerBatchCandidates.length > 0
                ? 'Yerel ayıklayıcı ile kalemler çıkarıldı. Onaylayıp kaydedebilirsiniz.'
                : 'Metinde geçerli tutar satırı bulunamadı (ör. "Migros 450 TL").';
            drawerResponse = '';
          } else {
            drawerResponse = buildLocalFallbackReply(mode, textInput, latest);
            drawerResponseSource = 'local';
            drawerNotice = 'API anahtarı girilmediği için yerel bütçe özeti gösterildi.';
          }
          return;
        }

        const summary = App.Hub.buildAiContextSummary();
        const callAi = App.Features.AiAssistantModule.callAiProvider;

        if (mode === 'ask') {
          const sys =
            'Sen Denkva uygulamasının sade, net ve yardımcı kişisel bütçe asistanısın. Mevcut dönem özeti, kalan esneklik, yaklaşan ödemeler ve nakit dip noktasına göre kısa, net Türkçe yanıt ver.';
          drawerResponse = await callAi(
            activeCfg,
            sys,
            `Güncel Bütçe Özeti:\n${summary}\n\nSoru:\n${textInput || 'Mevcut bütçe durumumu kısaca özetle.'}`
          );
          drawerResponseSource = 'ai';
        } else if (mode === 'savings') {
          const sys =
            'Sen Denkva uygulamasının pratik kişisel finans koçusun. Son dönem karnesi, keyfi harcamalar ve küçük sızıntılara bakarak en fazla 3 tek hamlelik, uygulanabilir Türkçe tasarruf önerisi ver.';
          drawerResponse = await callAi(activeCfg, sys, `Verilerime göre tasarruf ve sızıntı önerisi ver:\n${summary}`);
          drawerResponseSource = 'ai';
        } else if (mode === 'extract') {
          const sys =
            'Verilen metindeki tüm gelir ve gider kalemlerini ayıkla ve SADECE geçerli bir JSON dizisi döndür: [{"title":"Ad","amount":123.45,"kind":"expense"|"income","date":"YYYY-MM-DD","tag":"planli"|"keyfi"|"zorunlu"|""}]. Bugünün tarihi: ' +
            App.Utils.getTodayIso();
          const raw = await callAi(activeCfg, sys, textInput);
          const m = raw.match(/\[[\s\S]*\]/);
          if (!m) throw new Error('Yapısal liste okunamadı.');
          const arr = JSON.parse(m[0]);
          const tagMap = { planli: 'tag_planli', keyfi: 'tag_keyfi', zorunlu: 'tag_zorunlu' };
          drawerBatchCandidates = arr
            .filter((x) => x && Number(x.amount) > 0)
            .map((x) => {
              const tName = String(x.title || 'Kalem').trim();
              const isInc = x.kind === 'income';
              const gCat =
                !isInc && App.Features.QuickEntryBar && App.Features.QuickEntryBar.guessCategoryId
                  ? App.Features.QuickEntryBar.guessCategoryId(tName, latest.categories)
                  : (latest.categories.find((c) => c.id === 'cat_diger') || latest.categories[0]).id;
              return {
                selected: true,
                kind: isInc ? 'income' : 'expense',
                title: tName,
                amountTry: toTry(Number(x.amount), latest.currency, latest.rates),
                categoryId: isInc ? '' : gCat,
                date: typeof x.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : App.Utils.getTodayIso(),
                status: isInc ? 'received' : 'paid',
                tagId: tagMap[String(x.tag || '').toLowerCase()] || '',
              };
            });
          drawerResponse = '';
          drawerNotice =
            drawerBatchCandidates.length > 0
              ? 'Yapay zeka kalemleri ayıkladı. Kontrol edip tek tıkla kaydedebilirsiniz.'
              : 'Metinde kalem bulunamadı.';
        }
      } catch (err) {
        // Bağlantı kesilirse veya API hata verirse yerel fallback'e düzgün düş
        if (mode === 'extract') {
          drawerBatchCandidates = parseBatchTextLocally(textInput, latest);
          drawerNotice =
            'AI servisine ulaşılamadı; yerel ayıklayıcı devreye alındı (' +
            ((err && err.message) || 'Bağlantı hatası') +
            ').';
        } else {
          drawerResponse = buildLocalFallbackReply(mode, textInput, latest);
          drawerResponseSource = 'local';
          drawerNotice =
            'AI servisine ulaşılamadığı için yerel özet gösterildi (' +
            ((err && err.message) || 'Bağlantı hatası') +
            ').';
        }
      } finally {
        drawerLoading = false;
        renderAiDrawerBody(onGoSettings);
      }
    }

    body.querySelector('#dr-ask-btn').addEventListener('click', () => runDrawerAction('ask'));
    body.querySelector('#dr-savings-btn').addEventListener('click', () => runDrawerAction('savings'));
    body.querySelector('#dr-extract-btn').addEventListener('click', () => runDrawerAction('extract'));

    const clr = body.querySelector('#dr-clear-resp');
    if (clr) {
      clr.addEventListener('click', () => {
        drawerResponse = '';
        drawerNotice = '';
        renderAiDrawerBody(onGoSettings);
      });
    }

    // Toplu Onay Listesi olayları
    const batchCancel = body.querySelector('#dr-batch-cancel');
    if (batchCancel) {
      batchCancel.addEventListener('click', () => {
        drawerBatchCandidates = [];
        drawerNotice = '';
        renderAiDrawerBody(onGoSettings);
      });
    }

    body.querySelectorAll('[data-batch-idx]').forEach((row) => {
      const idx = Number(row.dataset.batchIdx);
      const item = drawerBatchCandidates[idx];
      if (!item) return;

      row.querySelector('.b-chk').addEventListener('change', (e) => {
        item.selected = e.target.checked;
        renderAiDrawerBody(onGoSettings);
      });
      row.querySelector('.b-title').addEventListener('input', (e) => {
        item.title = e.target.value;
      });
      row.querySelector('.b-date').addEventListener('change', (e) => {
        item.date = e.target.value || App.Utils.getTodayIso();
      });
      row.querySelector('.b-status').addEventListener('change', (e) => {
        item.status = e.target.value;
      });
      const catSel = row.querySelector('.b-cat');
      if (catSel) {
        catSel.addEventListener('change', (e) => {
          item.categoryId = e.target.value;
        });
      }
      const tagSel = row.querySelector('.b-tag');
      if (tagSel) {
        tagSel.addEventListener('change', (e) => {
          item.tagId = e.target.value;
        });
      }
    });

    const batchSave = body.querySelector('#dr-batch-save');
    if (batchSave) {
      batchSave.addEventListener('click', () => {
        const chosen = drawerBatchCandidates.filter((c) => c.selected);
        if (chosen.length === 0) return;

        chosen.forEach((c) => {
          if (c.kind === 'income') {
            if (App.Store.getState().incomeMode === 'single') {
              App.Store.setIncomeMode('items');
            }
            const dayNum = parseInt(String(c.date).split('-')[2], 10) || new Date().getDate();
            App.Store.addIncomeItem({
              title: c.title,
              amountTry: c.amountTry,
              amountType: 'fixed',
              frequency: 'once',
              dayOfMonth: dayNum,
              anchorDate: c.date,
              status: c.status === 'expected' ? 'expected' : 'received',
              isPrimary: false,
            });
          } else {
            const fallbackCat =
              (state.categories.find((cat) => cat.id === 'cat_diger') || state.categories[0]).id;
            App.Store.addExpense({
              title: c.title,
              amountTry: c.amountTry,
              categoryId: c.categoryId || fallbackCat,
              date: c.date,
              tagId: c.tagId || '',
              status: c.status === 'upcoming' ? 'upcoming' : 'paid',
              note: 'Toplu ayıklama',
            });
          }
        });

        if (App.ThemeFx) App.ThemeFx.triggerSparkle();
        drawerBatchCandidates = [];
        drawerDraft = '';
        drawerNotice = '';
        App.UI.showToast(`${chosen.length} kalem başarıyla kaydedildi!`);
        renderAiDrawerBody(onGoSettings);
      });
    }
  }

  function initAiDrawerListeners() {
    const backdrop = document.getElementById('ai-drawer-backdrop');
    const closeBtn = document.getElementById('ai-drawer-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeAiDrawer);
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeAiDrawer();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAiDrawer();
    });
  }

  App.Features = App.Features || {};
  App.Features.AiDrawer = { openAiDrawer, closeAiDrawer, initAiDrawerListeners };
})(window);
