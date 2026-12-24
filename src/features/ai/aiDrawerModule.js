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

  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const tCat = (c) => (c ? (App.I18n ? App.I18n.translateCategoryName(c) : c.name) : '');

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
        const k = (e.title || tt('ai.defaultExpenseTitle')).trim();
        freqMap[k] = (freqMap[k] || 0) + (Number(e.amountTry) || 0);
      });
      const topSmall = Object.entries(freqMap).sort((a, b) => b[1] - a[1])[0];

      const tips = [];
      if (keyfiTry > 0) {
        const cut25 = Math.round(keyfiTry * 0.25);
        tips.push(
          tt('ai.fbDiscretionaryTip', {
            amount: formatMoney(keyfiTry, state),
            cut: formatMoney(cut25, state),
          })
        );
      }
      if (smallTry > 0) {
        const topPart = topSmall
          ? tt('ai.fbLeakTopPart', { title: topSmall[0], amount: formatMoney(topSmall[1], state) })
          : '';
        tips.push(
          tt('ai.fbLeakTip', {
            count: smallExps.length,
            amount: formatMoney(smallTry, state),
            topPart,
          })
        );
      }
      if (lastRep) {
        tips.push(
          tt('ai.fbArchiveTip', {
            label: lastRep.label,
            pct: lastRep.discretionaryPct || 0,
            cat: lastRep.topCategoryName || tt('ai.unspecified'),
          })
        );
      }
      if (debtsSummary && debtsSummary.activeCount > 0) {
        const estTxt = debtsSummary.estimatedMonths
          ? tt('ai.fbEstMonths', { months: debtsSummary.estimatedMonths })
          : '';
        const st = debtsSummary.strategy;
        const stratTxt =
          st && st.snowball.solvable && st.avalanche.solvable
            ? tt('ai.fbDebtStrat', {
                snow: st.snowball.months,
                aval: st.avalanche.months,
                freed: formatMoney(st.freedMonthlyTry, state),
              })
            : '';
        tips.push(
          tt('ai.fbDebtPriorityTip', {
            count: debtsSummary.activeCount,
            remaining: formatMoney(debtsSummary.totalRemainingTry, state),
            monthly: formatMoney(debtsSummary.monthlyPlannedTry, state),
            est: estTxt,
            strat: stratTxt,
          })
        );
      }
      if (priceHikes && priceHikes.count > 0) {
        const topHike = priceHikes.items[0];
        tips.push(
          tt('ai.fbHikeTip', {
            count: priceHikes.count,
            impact: formatMoney(priceHikes.totalMonthlyImpactTry, state),
            title: topHike.title,
            pct: topHike.pct,
          })
        );
      }
      if (categoryLimitsSummary && (categoryLimitsSummary.exceededCount > 0 || categoryLimitsSummary.warningCount > 0)) {
        const risky = categoryLimitsSummary.items
          .filter((l) => l.status !== 'ok')
          .slice(0, 2)
          .map((l) => tt('ai.fbEnvelopeItem', { name: l.name, pct: l.pct }))
          .join(', ');
        tips.push(
          tt('ai.fbEnvelopeTip', {
            list: risky,
            days: categoryLimitsSummary.monthDaysLeft,
          })
        );
      }
      if (tips.length === 0) {
        tips.push(
          tt('ai.fbCleanTip', {
            free: formatMoney(Math.max(0, payments.freeCashAfterUpcomingTry), state),
          })
        );
      }
      return tips.join('\n');
    }

    // Genel bütçe sohbeti / dönem değerlendirmesi yerel özeti
    const lines = [
      tt('ai.fbStatusLine', {
        badge: health.badge,
        cash: formatMoney(payments.cashOnHandTry, state),
        upcoming: formatMoney(payments.upcomingTry, state),
        free: formatMoney(payments.freeCashAfterUpcomingTry, state),
      }),
      tt('ai.fbDailyPaceLine', {
        days: health.cycle.daysLeft,
        daily: formatMoney(dailySafeLimitTry, state),
      }),
    ];

    if (nextOut) {
      lines.push(
        tt('ai.fbNextBillLine', {
          date: nextOut.dateLabel,
          title: nextOut.title,
          amount: formatMoney(nextOut.amountTry, state),
        })
      );
    }
    if (dip) {
      lines.push(
        tt('ai.fbDipLine', {
          date: dip.dateLabel,
          min: formatMoney(dip.minBalanceTry, state),
          advice: dip.adviceText,
        })
      );
    }
    if (incomeTotals.expectedTry > 0) {
      lines.push(tt('ai.fbExpectedIncLine', { amount: formatMoney(incomeTotals.expectedTry, state) }));
    }
    if (bufferBalanceTry > 0) {
      lines.push(tt('ai.fbBufferLine', { amount: formatMoney(bufferBalanceTry, state) }));
    }
    if (debtsSummary && debtsSummary.activeCount > 0) {
      const estTxt = debtsSummary.estimatedMonths
        ? tt('ai.fbEstMonthsLong', { months: debtsSummary.estimatedMonths })
        : '';
      const st = debtsSummary.strategy;
      const stratPart =
        st && st.snowball.solvable && st.avalanche.solvable
          ? tt('ai.fbDebtStratShort', {
              snow: st.snowball.months,
              aval: st.avalanche.months,
              freed: formatMoney(st.freedMonthlyTry, state),
            })
          : '';
      lines.push(
        tt('ai.fbActiveDebtsLine', {
          count: debtsSummary.activeCount,
          remaining: formatMoney(debtsSummary.totalRemainingTry, state),
          monthly: formatMoney(debtsSummary.monthlyPlannedTry, state),
          est: estTxt,
          strat: stratPart,
        })
      );
    }
    if (goalsSummary && goalsSummary.count > 0) {
      lines.push(
        tt('ai.fbGoalsLine', {
          count: goalsSummary.count,
          saved: formatMoney(goalsSummary.totalSavedTry, state),
          target: formatMoney(goalsSummary.totalTargetTry, state),
          pct: goalsSummary.overallPct,
        })
      );
    }
    if (netWorthSummary && (accountsSummary.count > 0 || receivablesSummary.openCount > 0)) {
      const alloc = netWorthSummary.allocation;
      const allocTxt =
        alloc.total > 0
          ? tt('ai.fbAllocPart', { tryPct: alloc.tryPct, fxPct: alloc.fxPct, goldPct: alloc.goldPct })
          : '';
      const pendingPart =
        netWorthSummary.pendingReceivablesTry > 0
          ? tt('ai.fbPendingRecPart', {
              amount: formatMoney(netWorthSummary.pendingReceivablesTry, state),
              count: receivablesSummary.openCount,
            })
          : '';
      lines.push(
        tt('ai.fbNetWorthLine', {
          net: formatMoney(netWorthSummary.netWorthTry, state),
          assets: formatMoney(netWorthSummary.totalAssetsTry, state),
          liab: formatMoney(netWorthSummary.totalLiabilitiesTry, state),
          alloc: allocTxt,
          pending: pendingPart,
        })
      );
      if (accountsSummary.creditCardAccounts.length > 0 && netWorthSummary.creditCardDebtsTry > 0) {
        const futTry = accountsSummary.creditCardFutureInstallmentsTry || 0;
        const futTxt =
          futTry > 0
            ? tt('ai.fbCardFutPart', {
                current: formatMoney(accountsSummary.creditCardCurrentDebtsTry || 0, state),
                future: formatMoney(futTry, state),
              })
            : '';
        lines.push(
          tt('ai.fbCardLiabLine', {
            count: accountsSummary.creditCardAccounts.length,
            total: formatMoney(netWorthSummary.creditCardDebtsTry, state),
            fut: futTxt,
          })
        );
      }
    }
    if (categoryLimitsSummary && categoryLimitsSummary.count > 0) {
      const risky = categoryLimitsSummary.items.filter((l) => l.status !== 'ok');
      if (risky.length > 0) {
        lines.push(
          tt('ai.fbCatLimitsLine', {
            list: risky
              .slice(0, 3)
              .map((l) =>
                tt('ai.fbCatLimitItem', {
                  name: l.name,
                  pct: l.pct,
                  exceeded: l.status === 'exceeded' ? tt('ai.fbExceededTag') : '',
                })
              )
              .join(', '),
          })
        );
      }
    }
    if (priceHikes && priceHikes.count > 0) {
      lines.push(
        tt('ai.fbHikesShortLine', {
          count: priceHikes.count,
          impact: formatMoney(priceHikes.totalMonthlyImpactTry, state),
        })
      );
    }
    if (snap.inflationPulse) {
      const risers = snap.inflationPulse.topRisers
        .map((r) => tt('ai.fbRiserItem', { name: r.name, pct: r.pct }))
        .join(', ');
      lines.push(
        tt('ai.fbInflationLine', {
          sign: snap.inflationPulse.overallPct >= 0 ? '+' : '',
          pct: snap.inflationPulse.overallPct,
          risers: risers ? ` (${risers})` : '',
        })
      );
    }
    if (snap.laborInfo && snap.laborInfo.active) {
      lines.push(
        tt('ai.fbLaborLine', {
          hourly: formatMoney(snap.laborInfo.hourlyNetTry, state),
          hours: snap.laborInfo.monthlyHours,
        })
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
        ? tt('ai.extractedIncome')
        : tt('ai.extractedExpense');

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
      statusSlot.innerHTML = `<span class="health-pill ${hasKey ? 'good' : 'empty'}">${escapeHtml(
        hasKey ? tt('ai.statusByok') : tt('ai.statusLocal')
      )}</span>`;
    }

    const snapForDrawer = App.Hub.getSnapshot();
    const hasActiveDebts = Boolean(snapForDrawer.debtsSummary && snapForDrawer.debtsSummary.activeCount > 0);
    const quickPrompts = [
      tt('ai.qp1'),
      tt('ai.qp2'),
      tt('ai.qp3', { sym: currencyMeta.symbol }),
    ];
    if (hasActiveDebts) {
      quickPrompts.push(tt('ai.qp4'));
    }

    const configAccordionHtml = `
      <details class="plan-guide-card" style="margin-top:0;">
        <summary class="plan-guide-summary" style="padding:10px 12px; font-size:0.82rem;">
          <span>${escapeHtml(tt('ai.cfgSummary', { status: hasKey ? tt('ai.cfgConnected') : tt('ai.cfgLocal') }))}</span>
          <span class="plan-guide-chevron">${escapeHtml(tt('ai.cfgAdjust'))} ▾</span>
        </summary>
        <div class="plan-guide-body" style="padding:0 12px 12px;">
          <div class="ai-privacy-box" style="font-size:0.75rem;">
            ${tt('ai.cfgPrivacyHtml')}
          </div>
          <form id="dr-ai-cfg-form" class="form-grid" style="gap:8px;">
            <div class="form-grid cols-2">
              <div class="field">
                <label for="dr-ai-prov">${escapeHtml(tt('ai.cfgProvider'))}</label>
                <select id="dr-ai-prov" class="select" style="height:36px;">
                  <option value="gemini" ${cfg.provider === 'gemini' ? 'selected' : ''}>${escapeHtml(tt('ai.provGemini'))}</option>
                  <option value="openai" ${cfg.provider === 'openai' ? 'selected' : ''}>${escapeHtml(tt('ai.provOpenai'))}</option>
                  <option value="custom" ${cfg.provider === 'custom' ? 'selected' : ''}>${escapeHtml(tt('ai.provCustom'))}</option>
                </select>
              </div>
              <div class="field">
                <label for="dr-ai-model">${escapeHtml(tt('ai.cfgModel'))}</label>
                <input id="dr-ai-model" class="input" style="height:36px;" type="text" value="${escapeHtml(cfg.model || DRAWER_DEFAULT_MODELS[cfg.provider] || '')}" />
              </div>
            </div>
            <div id="dr-ai-custom-wrap" class="field" style="${cfg.provider === 'custom' ? '' : 'display:none;'}">
              <label for="dr-ai-url">${escapeHtml(tt('ai.cfgCustomUrl'))}</label>
              <input id="dr-ai-url" class="input" style="height:36px;" type="url" value="${escapeHtml(cfg.customEndpoint || '')}" placeholder="https://.../v1/chat/completions" />
            </div>
            <div class="field">
              <label for="dr-ai-key">${escapeHtml(tt('ai.cfgApiKey'))}</label>
              <div class="ai-key-row">
                <input id="dr-ai-key" class="input" style="height:36px;" type="${drawerShowKey ? 'text' : 'password'}" value="${escapeHtml(cfg.apiKey || '')}" placeholder="${escapeHtml(tt('ai.cfgApiKeyPh'))}" autocomplete="off" />
                <button type="button" id="dr-toggle-vis" class="btn btn-secondary btn-sm">${escapeHtml(drawerShowKey ? tt('ai.btnHide') : tt('ai.btnShow'))}</button>
              </div>
            </div>
            <div style="display:flex; justify-content:space-between; gap:8px;">
              <button type="button" id="dr-clear-key" class="btn btn-danger-soft btn-sm" ${hasKey ? '' : 'disabled style="opacity:0.5;"'}>${escapeHtml(tt('ai.btnDelete'))}</button>
              <button type="submit" class="btn btn-primary btn-sm">${escapeHtml(tt('ai.btnSave'))}</button>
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
              <strong>${escapeHtml(tt('ai.batchTitle', { count: drawerBatchCandidates.length }))}</strong>
              <button type="button" id="dr-batch-cancel" class="tag-reset-btn">${escapeHtml(tt('ai.btnCancel'))}</button>
            </div>
            <div class="list-stack">
              ${drawerBatchCandidates
                .map(
                  (c, idx) => `
                <div class="ai-batch-row" data-batch-idx="${idx}">
                  <div class="ai-batch-top">
                    <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
                      <input type="checkbox" class="b-chk" ${c.selected ? 'checked' : ''} />
                      <span class="sub-badge ${c.kind === 'income' ? '' : 'soon'}">${escapeHtml(c.kind === 'income' ? tt('ai.kindIncome') : tt('ai.kindExpense'))}</span>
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
                          ? `<option value="received" ${c.status === 'received' ? 'selected' : ''}>${escapeHtml(tt('ai.statusReceived'))}</option>
                             <option value="expected" ${c.status === 'expected' ? 'selected' : ''}>${escapeHtml(tt('ai.statusExpected'))}</option>`
                          : `<option value="paid" ${c.status === 'paid' ? 'selected' : ''}>${escapeHtml(tt('ai.statusPaid'))}</option>
                             <option value="upcoming" ${c.status === 'upcoming' ? 'selected' : ''}>${escapeHtml(tt('ai.statusUpcoming'))}</option>`
                      }
                    </select>
                    ${
                      c.kind === 'expense'
                        ? `<select class="select b-cat" style="height:28px; font-size:0.74rem; width:auto;">
                            ${state.categories
                              .map(
                                (cat) =>
                                  `<option value="${cat.id}" ${c.categoryId === cat.id ? 'selected' : ''}>${escapeHtml(tCat(cat))}</option>`
                              )
                              .join('')}
                          </select>
                          <select class="select b-tag" style="height:28px; font-size:0.74rem; width:auto;">
                            <option value="" ${!c.tagId ? 'selected' : ''}>${escapeHtml(tt('ai.noTag'))}</option>
                            <option value="tag_planli" ${c.tagId === 'tag_planli' ? 'selected' : ''}>${escapeHtml(tt('ai.tagPlanned'))}</option>
                            <option value="tag_keyfi" ${c.tagId === 'tag_keyfi' ? 'selected' : ''}>${escapeHtml(tt('ai.tagDiscretionary'))}</option>
                            <option value="tag_zorunlu" ${c.tagId === 'tag_zorunlu' ? 'selected' : ''}>${escapeHtml(tt('ai.tagEssential'))}</option>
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
              ${escapeHtml(tt('ai.batchSaveBtn', { count: selectedCount }))}
            </button>
          </div>`
        : '';

    body.innerHTML = `
      ${configAccordionHtml}

      <div>
        <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); margin-bottom:6px;">
          ${escapeHtml(tt('ai.quickPromptsLabel'))}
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
        <label for="drawer-prompt-input">${escapeHtml(tt('ai.promptLabel'))}</label>
        <textarea
          id="drawer-prompt-input"
          class="input"
          rows="4"
          style="height:auto; min-height:108px; padding:10px 12px; line-height:1.45; resize:vertical;"
          placeholder="${escapeHtml(tt('ai.promptPlaceholder'))}"
        >${escapeHtml(drawerDraft)}</textarea>
      </div>

      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" id="dr-ask-btn" class="btn btn-primary btn-sm" ${drawerLoading ? 'disabled' : ''}>
          ${escapeHtml(drawerLoading ? tt('ai.btnLoading') : tt('ai.btnAsk'))}
        </button>
        <button type="button" id="dr-savings-btn" class="btn btn-secondary btn-sm" ${drawerLoading ? 'disabled' : ''}>
          ${escapeHtml(tt('ai.btnSavings'))}
        </button>
        <button type="button" id="dr-extract-btn" class="btn btn-secondary btn-sm" ${drawerLoading ? 'disabled' : ''}>
          ${escapeHtml(tt('ai.btnExtract'))}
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
                <strong>${escapeHtml(drawerResponseSource === 'ai' ? tt('ai.respAiTitle') : tt('ai.respLocalTitle'))}</strong>
                <button type="button" id="dr-clear-resp" class="tag-reset-btn">${escapeHtml(tt('ai.btnClear'))}</button>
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
      drawerNotice = tt('ai.noticeKeyCleared');
      App.UI.showToast(tt('ai.toastKeyCleared'));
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
      App.UI.showToast(tt('ai.toastConfigSaved'));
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
        App.UI.showToast(tt('ai.toastPasteFirst'));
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
                ? tt('ai.noticeLocalExtracted')
                : tt('ai.noticeNoValidRows');
            drawerResponse = '';
          } else {
            drawerResponse = buildLocalFallbackReply(mode, textInput, latest);
            drawerResponseSource = 'local';
            drawerNotice = tt('ai.noticeLocalSummary');
          }
          return;
        }

        const summary = App.Hub.buildAiContextSummary();
        const callAi = App.Features.AiAssistantModule.callAiProvider;

        if (mode === 'ask') {
          const sys = tt('ai.sysPromptAsk');
          drawerResponse = await callAi(
            activeCfg,
            sys,
            tt('ai.userPromptAsk', { summary, question: textInput || tt('ai.defaultQuestion') })
          );
          drawerResponseSource = 'ai';
        } else if (mode === 'savings') {
          const sys = tt('ai.sysPromptSavings');
          drawerResponse = await callAi(activeCfg, sys, tt('ai.userPromptSavings', { summary }));
          drawerResponseSource = 'ai';
        } else if (mode === 'extract') {
          const schema = '[{"title":"...","amount":123.45,"kind":"expense"|"income","date":"YYYY-MM-DD","tag":"planli"|"keyfi"|"zorunlu"|""}]';
          const sys = tt('ai.sysPromptExtract', { today: App.Utils.getTodayIso(), schema });
          const raw = await callAi(activeCfg, sys, textInput);
          const m = raw.match(/\[[\s\S]*\]/);
          if (!m) throw new Error(tt('ai.errListParse'));
          const arr = JSON.parse(m[0]);
          const tagMap = { planli: 'tag_planli', keyfi: 'tag_keyfi', zorunlu: 'tag_zorunlu' };
          drawerBatchCandidates = arr
            .filter((x) => x && Number(x.amount) > 0)
            .map((x) => {
              const tName = String(x.title || tt('ai.defaultItemTitle')).trim();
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
              ? tt('ai.noticeAiExtracted')
              : tt('ai.noticeNoItemsFound');
        }
      } catch (err) {
        // Bağlantı kesilirse veya API hata verirse yerel fallback'e düzgün düş
        const errMsg = (err && err.message) || tt('ai.errConnection');
        if (mode === 'extract') {
          drawerBatchCandidates = parseBatchTextLocally(textInput, latest);
          drawerNotice = tt('ai.noticeFallbackExtract', { err: errMsg });
        } else {
          drawerResponse = buildLocalFallbackReply(mode, textInput, latest);
          drawerResponseSource = 'local';
          drawerNotice = tt('ai.noticeFallbackSummary', { err: errMsg });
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
              note: tt('ai.batchNote'),
            });
          }
        });

        if (App.ThemeFx) App.ThemeFx.triggerSparkle();
        drawerBatchCandidates = [];
        drawerDraft = '';
        drawerNotice = '';
        App.UI.showToast(tt('ai.toastBatchSaved', { count: chosen.length }));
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
