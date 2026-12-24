/* ==========================================================================
   MaaşAkışı - Özet & Gider/Harcama Takip Modülü
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  let activeCategoryFilter = 'ALL';
  let activeTagFilter = 'ALL';
  let activeStatusFilter = 'ALL'; // 'ALL' | 'upcoming'
  let activeSearchQuery = '';
  let visibleExpenseLimit = 30;
  let todayHorizonMode = '30d'; // '30d' | '12m'

  function renderExpensesView(container, onNavigateTab) {
    const snap = App.Hub.getSnapshot();
    const {
      state,
      incomeTotals,
      payments: payBreak,
      health,
      nextIncoming: nextIn,
      dueIncomes,
      timeline,
      projection,
      dailySafeLimitTry,
      bufferBalanceTry: bufferBal,
      categoryLimitsSummary: catLimits,
      priceHikes,
      memoryHints,
      estimatedFlow,
    } = snap;
    const { escapeHtml, formatMoney, formatDateTr } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const trSuf = App.I18n && App.I18n.trNumberSuffix ? App.I18n.trNumberSuffix : () => "'i";
    const intlLoc = App.I18n ? App.I18n.getIntlLocale() : 'tr-TR';
    const catLabel = (c) => (App.I18n ? App.I18n.translateCategoryName(c) : c ? c.name : '');
    const tagLabel = (tg) => (App.I18n ? App.I18n.translateTagName(tg) : tg ? tg.name : '');

    const totalIncomeTry = incomeTotals.totalTry;
    const receivedIncomeTry = incomeTotals.receivedTry;
    const expectedIncomeTry = incomeTotals.expectedTry;
    const totalExpensesTry = App.Store.getTotalExpensesTry();
    const cashOnHandTry = payBreak.cashOnHandTry;
    const freeAfterUpcomingTry = payBreak.freeCashAfterUpcomingTry;
    const projectedRemainingTry = payBreak.projectedFreeTry;
    const focusView = state.focusView || 'overview';

    // Otomatik sistem saati & dönem bitimine kalan gün sayacı
    const todayLiveLabel = new Intl.DateTimeFormat(intlLoc, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      weekday: 'long',
    }).format(new Date());
    const cycleCountdownLabel =
      health.cycle.daysLeft === 0
        ? tt('focus.paydayToday')
        : tt('focus.cycleEndsIn', { days: health.cycle.daysLeft });

    const liveDateStripHtml = `
      <div class="live-date-strip">
        <span class="live-date-text">${renderIcon('calendar', 14)} ${escapeHtml(todayLiveLabel)}</span>
        <span class="live-cycle-pill">${escapeHtml(cycleCountdownLabel)}</span>
      </div>
    `;

    const dip = timeline.cashDipPoint;
    const dipRadarCardHtml =
      dip && receivedIncomeTry > 0
        ? `<section class="card dip-radar-card status-${dip.status}">
            <div class="dip-radar-head">
              <div>
                <h3 class="card-title" style="font-size:0.95rem;">
                  ${renderIcon('activity', 16)} ${escapeHtml(tt('today.dipRadarTitle'))}
                  <span class="health-pill ${dip.status}">${escapeHtml(dip.isNegative ? tt('today.dipCritical') : dip.isLow ? tt('today.dipTight') : tt('today.dipSafe'))}</span>
                </h3>
                <p class="card-subtitle">${escapeHtml(dip.dateLabel)} ${escapeHtml(dip.weekdayLabel)} · ${escapeHtml(dip.triggerTitle)}</p>
              </div>
              <strong class="dip-radar-val" style="color:${dip.isNegative ? 'var(--danger)' : dip.isLow ? 'var(--warning)' : 'var(--success)'};">
                ${formatMoney(dip.minBalanceTry, state)}
              </strong>
            </div>
            <p class="dip-radar-advice">${escapeHtml(dip.adviceText)}</p>
          </section>`
        : '';

    const focusSwitcherHtml = `
      ${liveDateStripHtml}
      <div class="focus-bar" role="tablist" aria-label="${escapeHtml(tt('today.focusViewAria'))}">
        <button type="button" class="focus-pill ${focusView === 'overview' ? 'active' : ''}" data-focus-view="overview">
          ${escapeHtml(tt('focus.overview'))}
        </button>
        <button type="button" class="focus-pill ${focusView === 'today' ? 'active' : ''}" data-focus-view="today">
          ${escapeHtml(tt('focus.today'))}
        </button>
        <button type="button" class="focus-pill ${focusView === 'plan' ? 'active' : ''}" data-focus-view="plan">
          ${escapeHtml(tt('focus.plan'))}
        </button>
        <button type="button" class="focus-pill ${focusView === 'assets' ? 'active' : ''}" data-focus-view="assets">
          ${escapeHtml(tt('focus.assets'))}
        </button>
      </div>
    `;

    const estFlowHtml =
      estimatedFlow && estimatedFlow.hasNoEntryToday && receivedIncomeTry > 0
        ? `<div class="estimated-flow-bar">
            <span class="est-badge">${escapeHtml(tt('overview.estimatedBadge'))}</span>
            <span>
              ${escapeHtml(estimatedFlow.noteText)} · ${escapeHtml(tt('overview.estEndLabel'))}
              <strong style="color:${estimatedFlow.estimatedPeriodEndTry < 0 ? 'var(--danger)' : 'var(--text-primary)'};">
                ${formatMoney(estimatedFlow.estimatedPeriodEndTry, state)}
              </strong>
              <em class="est-source">(${escapeHtml(estimatedFlow.sourceLabel)})</em>
            </span>
          </div>`
        : '';

    // Odak 2: Bugün & Yaklaşanlar
    if (focusView === 'today') {
      const upcoming14 = timeline.events.filter((ev) => ev.daysLeft >= 0 && ev.daysLeft <= 14);
      const upcomingExpItems = state.expenses.filter((e) => e.status === 'upcoming');
      const gap = timeline.cashGapWarning;

      const horizonToggleHtml = `
        <div class="horizon-toggle-bar" role="tablist" aria-label="${escapeHtml(tt('today.horizonAria'))}">
          <button type="button" class="horizon-pill ${todayHorizonMode === '30d' ? 'active' : ''}" data-horizon="30d">${escapeHtml(tt('today.horizon30d'))}</button>
          <button type="button" class="horizon-pill ${todayHorizonMode === '12m' ? 'active' : ''}" data-horizon="12m">${escapeHtml(tt('today.horizon12m'))}</button>
        </div>
      `;

      container.innerHTML = `
        ${focusSwitcherHtml}
        ${estFlowHtml}
        <div class="hero-real-strip" style="margin:0 0 12px; justify-content:space-between; align-items:center;">
          <span>${escapeHtml(tt('today.dailyLimit'))} <strong>${formatMoney(dailySafeLimitTry, state)}</strong> · ${escapeHtml(tt('today.cashOnHand'))} <strong>${formatMoney(cashOnHandTry, state)}</strong></span>
          <button type="button" id="today-go-plan-focus" class="tag-reset-btn">${escapeHtml(tt('focus.plan'))} ›</button>
        </div>
        ${horizonToggleHtml}
        ${todayHorizonMode === '12m' ? '<section id="today-life-timeline-mount" class="card"></section>' : dipRadarCardHtml}

        ${
          gap
            ? `<section class="card" style="padding:14px;">
                <div class="cash-gap-alert compact" style="margin:0;">
                  <div class="cash-gap-flex">
                    <div>
                      <strong>${escapeHtml(tt('today.cashGapRisk'))}</strong>
                      <span>${tt('today.cashGapBodyHtml', { date: escapeHtml(gap.riskDateLabel), title: escapeHtml(gap.triggerTitle), amount: formatMoney(gap.shortfallTry, state) })}</span>
                    </div>
                    <button type="button" id="today-open-prio" class="btn btn-secondary btn-sm">${escapeHtml(tt('today.managePriority'))}</button>
                  </div>
                </div>
              </section>`
            : ''
        }

        <section class="card">
          <div class="card-header" style="margin-bottom:10px;">
            <div>
              <h2 class="card-title">${renderIcon('calendar', 18)} ${escapeHtml(tt('today.miniCalTitle'))}</h2>
              <p class="card-subtitle">${escapeHtml(tt('today.miniCalSub'))}</p>
            </div>
          </div>
          <div id="today-mini-cal-mount"></div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${renderIcon('calendar', 18)} ${escapeHtml(tt('today.next14Title'))}</h2>
              <p class="card-subtitle">${escapeHtml(tt('today.next14Sub'))}</p>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" id="today-export-ics" class="btn btn-secondary btn-sm" title="${escapeHtml(tt('today.exportIcsTitle'))}">
                📅 ${escapeHtml(tt('today.exportIcsBtn'))}
              </button>
              <button type="button" id="today-add-exp" class="btn btn-primary btn-sm">
                ${renderIcon('plus', 15)} ${escapeHtml(tt('overview.addExpenseBtn'))}
              </button>
            </div>
          </div>
          ${
            upcoming14.length === 0
              ? `<div class="empty-state"><strong>${escapeHtml(tt('today.next14EmptyTitle'))}</strong><p>${escapeHtml(tt('today.next14EmptyDesc'))}</p></div>`
              : `<div class="timeline-list">
                  ${upcoming14
                    .map((ev) => {
                      const isInc = ev.type === 'income';
                      const dayMeta =
                        ev.daysLeft === 0
                          ? tt('common.today')
                          : ev.daysLeft === 1
                          ? tt('today.tomorrow')
                          : tt('today.inDays', { days: ev.daysLeft });
                      return `
                        <div class="timeline-row ${isInc ? 'inflow' : 'outflow'}">
                          <div class="timeline-date-col">
                            <strong>${escapeHtml(ev.dateLabel)}</strong>
                            <span>${escapeHtml(ev.weekdayLabel)}</span>
                          </div>
                          <div class="timeline-dot ${isInc ? 'in' : 'out'}"></div>
                          <div class="timeline-body">
                            <div class="item-title">${escapeHtml(ev.title)}</div>
                            <div class="item-meta">${escapeHtml(dayMeta)}</div>
                          </div>
                          <div class="timeline-amount ${isInc ? 'income' : 'expense'}">
                            ${isInc ? '+' : '-'}${formatMoney(ev.amountTry, state)}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </section>

        ${
          upcomingExpItems.length > 0
            ? `<section class="card">
                <div class="card-header">
                  <div>
                    <h2 class="card-title">${escapeHtml(tt('today.upcomingExpTitle'))}</h2>
                    <p class="card-subtitle">${escapeHtml(tt('today.upcomingExpSub'))}</p>
                  </div>
                </div>
                <div class="list-stack">
                  ${upcomingExpItems
                    .map((exp) => `
                      <div class="list-item">
                        <div>
                          <div class="item-title">${escapeHtml(exp.title)}</div>
                          <div class="item-meta">${escapeHtml(catLabel(App.Store.getCategoryById(exp.categoryId)))} · ${escapeHtml(formatDateTr(exp.date))}</div>
                        </div>
                        <div class="list-item-right">
                          <button type="button" class="status-toggle-pill sm expected" data-action="toggle-exp-status" data-id="${exp.id}">⏳ ${escapeHtml(tt('common.upcoming'))}</button>
                          <strong class="item-amount expense">-${formatMoney(exp.amountTry, state)}</strong>
                        </div>
                      </div>
                    `)
                    .join('')}
                </div>
              </section>`
            : ''
        }
      `;

      bindFocusSwitcher(container);
      const goPlanFocus = container.querySelector('#today-go-plan-focus');
      if (goPlanFocus) {
        goPlanFocus.addEventListener('click', () => App.Store.setFocusView('plan'));
      }
      container.querySelectorAll('[data-horizon]').forEach((btn) => {
        btn.addEventListener('click', () => {
          todayHorizonMode = btn.dataset.horizon === '12m' ? '12m' : '30d';
          renderExpensesView(container, onNavigateTab);
        });
      });
      if (todayHorizonMode === '12m' && App.Features.LifeTimeline) {
        App.Features.LifeTimeline.renderLifeTimeline(container.querySelector('#today-life-timeline-mount'));
      }

      if (App.Features.MiniCalendar) {
        App.Features.MiniCalendar.renderMiniCalendar(container.querySelector('#today-mini-cal-mount'));
      }
      const prioBtn = container.querySelector('#today-open-prio');
      if (prioBtn && App.Features.PriorityModule) {
        prioBtn.addEventListener('click', () => App.Features.PriorityModule.openPriorityModal());
      }
      const exportIcsBtn = container.querySelector('#today-export-ics');
      if (exportIcsBtn) {
        exportIcsBtn.addEventListener('click', () => {
          if (App.CalendarExport && App.CalendarExport.exportUpcomingPaymentsIcs) {
            const res = App.CalendarExport.exportUpcomingPaymentsIcs();
            if (res && res.ok) {
              App.UI.showToast(tt('today.icsDownloaded', { count: res.count }));
            } else {
              App.UI.showToast((res && res.error) || tt('today.icsEmpty'));
            }
          }
        });
      }
      container.querySelector('#today-add-exp').addEventListener('click', () => openExpenseModal(null));
      container.querySelectorAll('[data-action="toggle-exp-status"]').forEach((btn) => {
        btn.addEventListener('click', () => App.Store.toggleExpenseStatus(btn.dataset.id));
      });
      return;
    }

    // Odak 3: Tampon & Plan
    if (focusView === 'plan') {
      const memHtml =
        memoryHints.length > 0
          ? `<section class="card">
              <div class="card-header">
                <div>
                  <h2 class="card-title">${escapeHtml(tt('planTab.memoryTitle'))}</h2>
                  <p class="card-subtitle">${escapeHtml(tt('planTab.memorySub'))}</p>
                </div>
              </div>
              <div class="memory-hints-list">
                ${memoryHints
                  .map((h) => `<div class="memory-hint-item level-${h.level}">${escapeHtml(h.text)}</div>`)
                  .join('')}
              </div>
            </section>`
          : '';

      container.innerHTML = `
        ${focusSwitcherHtml}
        <section id="focus-buffer-mount" class="card"></section>
        <section id="focus-goals-mount" class="card"></section>
        <section id="focus-debts-mount" class="card"></section>
        ${
          projection && projection.hasIncome
            ? `<section class="card">
                <div class="card-header">
                  <div>
                    <h2 class="card-title">${renderIcon('activity', 18)} ${escapeHtml(tt('planTab.projTitle'))}</h2>
                    <p class="card-subtitle">${escapeHtml(tt('planTab.projSub'))}</p>
                  </div>
                  <button type="button" id="focus-go-plans" class="btn btn-secondary btn-sm">${escapeHtml(tt('planTab.goPlans'))}</button>
                </div>
                <div class="proj-stats-row">
                  <div class="proj-stat">
                    <span class="item-meta">${escapeHtml(tt('planTab.dailyBurn'))}</span>
                    <strong>${formatMoney(projection.dailyBurnTry, state)}${escapeHtml(tt('common.perDay'))}</strong>
                  </div>
                  <div class="proj-stat">
                    <span class="item-meta">${escapeHtml(tt('planTab.runwayLabel'))}</span>
                    <strong style="color:${projection.willRunOutEarly ? 'var(--danger)' : 'var(--success)'};">
                      ${escapeHtml(projection.willRunOutEarly ? tt('planTab.daysCount', { days: projection.daysCanLast }) : tt('planTab.lastsToPayday'))}
                    </strong>
                  </div>
                  <div class="proj-stat">
                    <span class="item-meta">${escapeHtml(tt('planTab.estPeriodEnd'))}</span>
                    <strong style="color:${projection.projectedEndBalanceTry < 0 ? 'var(--danger)' : 'var(--success)'};">
                      ${formatMoney(projection.projectedEndBalanceTry, state)}
                    </strong>
                  </div>
                </div>
              </section>`
            : ''
        }
        ${memHtml}
        <section id="focus-period-mount" class="card"></section>
      `;

      bindFocusSwitcher(container);
      if (App.Features.BufferModule) {
        App.Features.BufferModule.renderBufferModule(container.querySelector('#focus-buffer-mount'));
      }
      if (App.Features.GoalsModule) {
        App.Features.GoalsModule.renderGoalsModule(container.querySelector('#focus-goals-mount'));
      }
      if (App.Features.DebtsModule) {
        App.Features.DebtsModule.renderDebtsModule(container.querySelector('#focus-debts-mount'));
      }
      if (App.Features.PeriodCloseModule) {
        App.Features.PeriodCloseModule.renderPeriodCloseSection(container.querySelector('#focus-period-mount'));
      }
      const goPlans = container.querySelector('#focus-go-plans');
      if (goPlans) {
        goPlans.addEventListener('click', () => {
          if (typeof onNavigateTab === 'function') onNavigateTab('plans');
        });
      }
      return;
    }

    // Odak 4: Varlık & Kartlar (Faz 10)
    if (focusView === 'assets') {
      container.innerHTML = `
        ${focusSwitcherHtml}
        <div id="focus-assets-mount"></div>
      `;
      bindFocusSwitcher(container);
      if (App.Features.AssetsAndCards) {
        App.Features.AssetsAndCards.renderAssetsAndCardsView(container.querySelector('#focus-assets-mount'));
      }
      return;
    }

    const memoryBannerHtml =
      memoryHints.length > 0
        ? `<div class="memory-inline-note">
            <strong>${escapeHtml(tt('overview.periodMemory'))}</strong> ${escapeHtml(memoryHints[0].text)}
          </div>`
        : '';

    const nextInPillText = nextIn
      ? nextIn.daysLeft === 0
        ? tt('overview.todayPill', { amount: formatMoney(nextIn.amountTry, state), title: nextIn.title })
        : tt('overview.nextIncomePill', { days: nextIn.daysLeft, amount: formatMoney(nextIn.amountTry, state) })
      : tt('overview.paydayPill', { day: state.payday });

    // Eğer seçili filtre kategorisi silindiyse sıfırla
    if (
      activeCategoryFilter !== 'ALL' &&
      !state.categories.some((c) => c.id === activeCategoryFilter)
    ) {
      activeCategoryFilter = 'ALL';
    }

    function computeFilteredExpenses() {
      const nq = activeSearchQuery.trim().toLocaleLowerCase(intlLoc);
      const list = state.expenses
        .filter((exp) => {
          const catOk = activeCategoryFilter === 'ALL' || exp.categoryId === activeCategoryFilter;
          const tagOk = activeTagFilter === 'ALL' || (exp.tagId || '') === activeTagFilter;
          const statusOk = activeStatusFilter === 'ALL' || exp.status === activeStatusFilter;
          if (!catOk || !tagOk || !statusOk) return false;
          if (!nq) return true;
          const cat = App.Store.getCategoryById(exp.categoryId);
          const hay = `${exp.title || ''} ${exp.note || ''} ${cat ? catLabel(cat) : ''} ${cat ? cat.name : ''}`.toLocaleLowerCase(intlLoc);
          return hay.includes(nq);
        })
        .slice()
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const active =
        activeCategoryFilter !== 'ALL' ||
        activeTagFilter !== 'ALL' ||
        activeStatusFilter !== 'ALL' ||
        Boolean(nq);
      const sumTry = list.reduce((s, e) => s + (Number(e.amountTry) || 0), 0);
      return { list, active, sumTry };
    }

    const initialFiltered = computeFilteredExpenses();
    const filteredExpenses = initialFiltered.list;
    const hasActiveExpFilter = initialFiltered.active;
    const filteredSumTry = initialFiltered.sumTry;

    // Etiket bazlı dağılım özeti
    const tagTotals = {};
    let totalTaggedTry = 0;
    state.expenses.forEach((exp) => {
      if (exp.tagId && (Number(exp.amountTry) || 0) > 0) {
        tagTotals[exp.tagId] = (tagTotals[exp.tagId] || 0) + (Number(exp.amountTry) || 0);
        totalTaggedTry += Number(exp.amountTry) || 0;
      }
    });
    const tagBreakdownList = (state.tags || [])
      .map((t) => ({
        ...t,
        amountTry: tagTotals[t.id] || 0,
        pct: totalTaggedTry > 0 ? Math.round(((tagTotals[t.id] || 0) / totalTaggedTry) * 100) : 0,
      }))
      .filter((t) => t.amountTry > 0)
      .sort((a, b) => b.amountTry - a.amountTry);

    const tagSummaryHtml =
      tagBreakdownList.length > 0
        ? `<div class="tag-summary-box">
            <div class="tag-summary-head">
              <span>${escapeHtml(tt('overview.tagBreakdown'))}</span>
              ${
                activeTagFilter !== 'ALL'
                  ? `<button type="button" class="tag-reset-btn" data-tag-filter="ALL">${escapeHtml(tt('overview.clearFilters'))}</button>`
                  : `<span class="hint-text">${escapeHtml(tt('overview.tagFilterHint'))}</span>`
              }
            </div>
            <div class="tag-summary-bar">
              ${tagBreakdownList
                .map(
                  (t) =>
                    `<span style="width:${t.pct}%; background:${escapeHtml(t.color)};" title="${escapeHtml(tagLabel(t))} ${t.pct}%"></span>`
                )
                .join('')}
            </div>
            <div class="tag-pills-row">
              ${tagBreakdownList
                .map(
                  (t) => `
                <button type="button" class="tag-stat-pill ${activeTagFilter === t.id ? 'active' : ''}" data-tag-filter="${t.id}">
                  <span class="chip-dot" style="background:${escapeHtml(t.color)};"></span>
                  <span>${escapeHtml(tagLabel(t))}</span>
                  <strong>${t.pct}%</strong>
                  <span class="item-meta">(${formatMoney(t.amountTry, state)})</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>`
        : '';

    const upcomingCount = state.expenses.filter((e) => e.status === 'upcoming').length;
    const keyfiExps = state.expenses.filter((e) => e.tagId === 'tag_keyfi');
    const keyfiLaborTxt =
      keyfiExps.length > 0 && App.Hub && App.Hub.formatLaborShort
        ? App.Hub.formatLaborShort(keyfiExps.reduce((s, e) => s + (Number(e.amountTry) || 0), 0))
        : '';

    // Faz 11: Dijital Zarf (Kategori Limitleri) — yalnızca en az 1 limit varsa kompakt tek satırlık/katlanabilir şerit
    const catLimitsStripHtml =
      catLimits && catLimits.count > 0
        ? `<details class="cat-limits-strip ${catLimits.exceededCount > 0 ? 'has-exceeded' : catLimits.warningCount > 0 ? 'has-warning' : ''}" ${catLimits.exceededCount > 0 || catLimits.warningCount > 0 ? 'open' : ''}>
            <summary class="cat-limits-summary">
              <span class="cat-limits-summary-left">
                <strong>${renderIcon('target', 14)} ${escapeHtml(tt('overview.digitalEnvelopes'))}</strong>
                <span class="sub-badge">${escapeHtml(tt('overview.limitCount', { count: catLimits.count }))}</span>
                ${
                  catLimits.exceededCount > 0
                    ? `<span class="cat-limit-badge exceeded">${escapeHtml(tt('overview.limitExceededBadge', { count: catLimits.exceededCount }))}</span>`
                    : ''
                }
                ${
                  catLimits.warningCount > 0
                    ? `<span class="cat-limit-badge warning">${escapeHtml(tt('overview.limitWarnBadge', { count: catLimits.warningCount }))}</span>`
                    : ''
                }
              </span>
              <span class="plan-guide-chevron">${escapeHtml(tt('overview.detailsToggle'))} ▾</span>
            </summary>
            <div class="cat-limits-list">
              ${catLimits.items
                .map((lim) => {
                  const limCat = App.Store.getCategoryById(lim.categoryId);
                  const limName = limCat ? catLabel(limCat) : lim.name;
                  const statusLabel =
                    lim.status === 'exceeded'
                      ? tt('overview.limitExceededLine', { over: formatMoney(lim.overTry, state) })
                      : lim.status === 'warning'
                      ? tt('overview.limitWarnLine', { pct: lim.pct, suf: trSuf(lim.pct, 'loc') + 'sin', days: lim.monthDaysLeft })
                      : tt('overview.limitOkLine', { rem: formatMoney(lim.remainingTry, state), pct: lim.pct });
                  return `
                    <button type="button" class="cat-limit-row status-${lim.status}" data-limit-cat-filter="${lim.categoryId}">
                      <div class="cat-limit-row-top">
                        <span class="cat-limit-name">
                          <span class="chip-dot" style="background:${escapeHtml(lim.color)};"></span>
                          <strong>${escapeHtml(limName)}</strong>
                        </span>
                        <span class="cat-limit-nums">
                          ${formatMoney(lim.spentTry, state)} / ${formatMoney(lim.limitTry, state)}
                        </span>
                      </div>
                      <div class="cat-limit-bar-track">
                        <span class="cat-limit-bar-fill status-${lim.status}" style="width:${lim.barPct}%;"></span>
                      </div>
                      <div class="cat-limit-row-foot">
                        <span class="cat-limit-status-txt status-${lim.status}">${escapeHtml(statusLabel)}</span>
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </details>`
        : '';

    const searchAndFilterBarHtml =
      state.expenses.length > 0
        ? `
          <div class="exp-search-bar">
            <div class="exp-search-input-wrap">
              <span class="exp-search-ico" aria-hidden="true">${renderIcon('search', 15)}</span>
              <input
                id="exp-search-input"
                class="input exp-search-input"
                type="search"
                placeholder="${escapeHtml(tt('overview.searchPlaceholder'))}"
                value="${escapeHtml(activeSearchQuery)}"
                autocomplete="off"
              />
            </div>
            <select id="exp-cat-filter-sel" class="select exp-cat-select" aria-label="${escapeHtml(tt('overview.allCategories'))}">
              <option value="ALL" ${activeCategoryFilter === 'ALL' ? 'selected' : ''}>${escapeHtml(tt('overview.allCategories'))}</option>
              ${state.categories
                .map(
                  (c) =>
                    `<option value="${c.id}" ${activeCategoryFilter === c.id ? 'selected' : ''}>${escapeHtml(catLabel(c))}</option>`
                )
                .join('')}
            </select>
            <button type="button" id="open-cat-limits-btn" class="btn btn-secondary btn-sm exp-limits-btn">
              ${renderIcon('target', 14)} ${escapeHtml(tt('overview.limitsBtn'))}${catLimits && catLimits.count > 0 ? ` (${catLimits.count})` : ''}
            </button>
          </div>
          <div class="filter-chips">
            <button type="button" class="chip ${!hasActiveExpFilter ? 'active' : ''}" data-exp-quick="ALL">
              ${escapeHtml(tt('common.all'))} (${state.expenses.length})
            </button>
            <button type="button" class="chip ${activeStatusFilter === 'upcoming' ? 'active' : ''}" data-exp-status="upcoming">
              ${escapeHtml(tt('common.upcoming'))} (${upcomingCount})
            </button>
            <button type="button" class="chip ${activeTagFilter === 'tag_keyfi' ? 'active' : ''}" data-tag-filter="tag_keyfi">
              ${escapeHtml(tt('categories.tags.tag_keyfi'))}${keyfiLaborTxt ? ` · ${escapeHtml(keyfiLaborTxt)}` : ''}
            </button>
            <button type="button" class="chip ${activeTagFilter === 'tag_zorunlu' ? 'active' : ''}" data-tag-filter="tag_zorunlu">
              ${escapeHtml(tt('categories.tags.tag_zorunlu'))}
            </button>
            <button type="button" class="chip ${activeTagFilter === 'tag_planli' ? 'active' : ''}" data-tag-filter="tag_planli">
              ${escapeHtml(tt('categories.tags.tag_planli'))}
            </button>
          </div>
          <div id="exp-filter-summary-slot">${
            hasActiveExpFilter
              ? `<div class="exp-filter-summary">
                  <span>${escapeHtml(tt('overview.showingFiltered', { count: filteredExpenses.length, sum: formatMoney(filteredSumTry, state) }))}</span>
                  <button type="button" id="exp-filter-clear-btn" class="tag-reset-btn">${escapeHtml(tt('overview.filterClear'))}</button>
                </div>`
              : ''
          }</div>
        `
        : '';

    function buildExpenseListMarkup(list, isFiltered) {
      const visible = list.slice(0, visibleExpenseLimit);
      const hiddenCount = Math.max(0, list.length - visible.length);
      if (list.length === 0) {
        return isFiltered
          ? App.UI.renderEmptyState({
              iconName: 'search',
              title: tt('overview.noFilterTitle'),
              desc: tt('overview.noFilterDesc'),
              actionLabel: tt('overview.clearFilters'),
              actionAttr: 'data-exp-clear-inline="1"',
            })
          : App.UI.renderEmptyState({
              iconName: 'plus',
              title: tt('overview.noExpensesTitle'),
              desc: tt('overview.noExpensesDesc'),
              actionId: 'empty-add-exp-btn',
              actionLabel: tt('overview.addFirstExpense'),
              actionClass: 'btn-primary',
            });
      }
      return `<div class="list-stack">
            ${visible
              .map((exp) => {
                const cat = App.Store.getCategoryById(exp.categoryId);
                const tag = App.Store.getTagById(exp.tagId);
                const linkedAcc = exp.accountId && App.Store.getAccountById ? App.Store.getAccountById(exp.accountId) : null;
                const accBadgeHtml = linkedAcc
                  ? `<span class="exp-account-pill">${renderIcon('credit-card', 11)} ${escapeHtml(linkedAcc.name)}</span>`
                  : '';
                const hikeInfo = priceHikes && priceHikes.byExpId ? priceHikes.byExpId[exp.id] : null;
                const hikeBadgeHtml = hikeInfo
                  ? `<span class="price-hike-badge">${renderIcon('alert-triangle', 11)} ${escapeHtml(tt('overview.hikeBadge', { pct: hikeInfo.pct, prev: formatMoney(hikeInfo.previousAmountTry, state) }))}</span>`
                  : '';
                const isOverdueExp = exp.status === 'upcoming' && exp.date && exp.date < App.Utils.getTodayIso();
                const recurringBadgeHtml = exp.isRecurring
                  ? `<span class="exp-account-pill">${renderIcon('repeat', 11)} ${escapeHtml(tt('overview.recurringBadge'))}</span>`
                  : '';
                const instBadgeHtml =
                  exp.installmentCount > 1 && exp.installmentNumber > 0
                    ? `<span class="exp-inst-pill">${renderIcon('credit-card', 11)} ${escapeHtml(tt('overview.installmentBadge', { cur: exp.installmentNumber, total: exp.installmentCount }))}</span>`
                    : '';
                const tagPillHtml = tag
                  ? `<span class="exp-tag-pill" style="background:${escapeHtml(tag.color)}20; color:${escapeHtml(tag.color)};">${escapeHtml(tagLabel(tag))}</span>`
                  : '';
                return `
                  <div class="list-item">
                    <div class="list-item-left">
                      <span class="cat-badge-icon" style="background:${escapeHtml(cat.color)};">
                        ${renderIcon(cat.icon, 18)}
                      </span>
                      <div style="min-width:0;">
                        <div class="item-title">
                          ${escapeHtml(exp.title)}
                          <span class="row-date-badge ${isOverdueExp ? 'overdue' : ''}">${escapeHtml(formatDateTr(exp.date))}${isOverdueExp ? ' · ' + escapeHtml(tt('overview.overdue')) : ''}</span>
                          ${tagPillHtml}
                          ${instBadgeHtml}
                          ${recurringBadgeHtml}
                          ${accBadgeHtml}
                          ${hikeBadgeHtml}
                        </div>
                        <div class="item-meta">
                          ${escapeHtml(catLabel(cat))}${exp.note ? ' · ' + escapeHtml(exp.note) : ''}
                        </div>
                      </div>
                    </div>
                    <div class="list-item-right">
                      <button
                        type="button"
                        class="status-toggle-pill sm ${exp.status === 'upcoming' ? 'expected' : 'received'}"
                        data-action="toggle-exp-status"
                        data-id="${exp.id}"
                      >
                        ${exp.status === 'upcoming' ? escapeHtml(tt('common.upcoming')) : '✓ ' + escapeHtml(tt('common.paid'))}
                      </button>
                      <div class="exp-amount-col">
                        <span class="item-amount expense">-${formatMoney(exp.amountTry, state)}</span>
                        ${
                          App.Hub && App.Hub.formatLaborShort && App.Hub.formatLaborShort(exp.amountTry)
                            ? `<span class="labor-mini-badge">${escapeHtml(App.Hub.formatLaborShort(exp.amountTry))}</span>`
                            : ''
                        }
                      </div>
                      <button type="button" class="btn-icon-sm" data-action="edit-exp" data-id="${exp.id}" title="${escapeHtml(tt('common.edit'))}">
                        ${renderIcon('edit', 16)}
                      </button>
                      <button type="button" class="btn-icon-sm danger" data-action="delete-exp" data-id="${exp.id}" title="${escapeHtml(tt('common.delete'))}">
                        ${renderIcon('trash', 16)}
                      </button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
          ${
            hiddenCount > 0
              ? `<div style="text-align:center; margin-top:12px;">
                  <button type="button" id="load-more-expenses-btn" class="btn btn-secondary btn-sm">
                    ${escapeHtml(tt('overview.showMore', { count: hiddenCount }))}
                  </button>
                </div>`
              : ''
          }`;
    }

    const expenseListHtml = buildExpenseListMarkup(filteredExpenses, hasActiveExpFilter);

    const paceMarkerHtml =
      totalIncomeTry > 0 && health.cycleProgressPct > 0
        ? `<div class="pace-marker" style="left:${health.cycleProgressPct}%;" title="${escapeHtml(tt('today.paceMarkerTitle', { pct: health.cycleProgressPct }))}">
            <span class="pace-marker-dot"></span>
          </div>`
        : '';

    const hasExpected = expectedIncomeTry > 0;
    const hasUpcomingBills = payBreak.upcomingTry > 0;
    const isFreshEmpty =
      totalIncomeTry <= 0 && state.expenses.length === 0 && (state.subscriptions || []).length === 0;

    // İlk açılış (tamamen boşken) için tek tıkla denenebilir gerçekçi başlangıç kartı
    const onboardingCardHtml = isFreshEmpty
      ? `<section class="card onboarding-card">
          <div class="card-header" style="margin-bottom:10px;">
            <div>
              <h2 class="card-title">${renderIcon('sparkles', 18)} ${escapeHtml(tt('overview.welcomeTitle'))}</h2>
              <p class="card-subtitle">${escapeHtml(tt('overview.welcomeSub'))}</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" id="onb-wizard-start-btn" class="btn btn-primary btn-sm">${renderIcon('sparkles', 14)} ${escapeHtml(tt('overview.startWizard'))}</button>
              <button type="button" id="onb-manual-btn" class="btn btn-secondary btn-sm">${escapeHtml(tt('overview.enterOwnIncome'))}</button>
            </div>
          </div>
          <div class="profiles-grid">
            ${(App.Defaults.LIFE_PROFILES || [])
              .map(
                (p) => {
                  const pNameKey = 'today.profile_' + p.id + '_name';
                  const pTagKey = 'today.profile_' + p.id + '_tagline';
                  const pName = tt(pNameKey) !== pNameKey ? tt(pNameKey) : p.name;
                  const pTag = tt(pTagKey) !== pTagKey ? tt(pTagKey) : p.tagline;
                  return `
              <div class="profile-card">
                <div class="profile-card-head">
                  <span class="profile-dot" style="background:${escapeHtml(p.color)};"></span>
                  <strong>${escapeHtml(pName)}</strong>
                </div>
                <p class="profile-tagline">${escapeHtml(pTag)}</p>
                <button type="button" class="btn btn-secondary btn-sm" style="width:100%; margin-top:auto;" data-quick-start="${p.id}">
                  ${escapeHtml(tt('overview.tryOneClick'))}
                </button>
              </div>
            `;
                }
              )
              .join('')}
          </div>
        </section>`
      : '';

    // Sıradaki en yakın ödeme (Outflow)
    const nextOutflow = timeline.events.find((ev) => ev.type !== 'income') || null;
    const nextBillMain = nextOutflow
      ? formatMoney(nextOutflow.amountTry, state)
      : hasUpcomingBills
      ? formatMoney(payBreak.upcomingTry, state)
      : tt('common.none');
    const nextBillSub = nextOutflow
      ? `${nextOutflow.title} · ${nextOutflow.dateLabel}`
      : hasUpcomingBills
      ? tt('overview.qNextBillTotal')
      : tt('overview.qNextBillNone');

    // Eyleme dönük Nakit Sıkışması Uyarısı
    const gap = timeline.cashGapWarning;
    const canCoverFromBuffer = gap && bufferBal > 0 ? Math.min(gap.shortfallTry, bufferBal) : 0;
    const gapActionAdvice = gap
      ? canCoverFromBuffer > 0
        ? tt('today.gapAdviceBufferHtml', { amount: formatMoney(canCoverFromBuffer, state) })
        : escapeHtml(tt('today.gapAdviceFlex'))
      : '';

    const heroGapHtml = gap
      ? `<div class="cash-gap-alert compact" style="margin-top:10px;">
          <div class="cash-gap-flex">
            <div>
              <strong>${escapeHtml(tt('today.gapHeading'))}</strong>
              <span>
                ${tt('today.gapSummaryHtml', { date: escapeHtml(gap.riskDateLabel), title: escapeHtml(gap.triggerTitle), amount: formatMoney(gap.shortfallTry, state) })} ${gapActionAdvice}
              </span>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${
                canCoverFromBuffer > 0
                  ? `<button type="button" id="hero-draw-buffer-btn" class="btn btn-primary btn-sm">${escapeHtml(tt('today.drawFromBufferBtn', { amount: formatMoney(canCoverFromBuffer, state) }))}</button>`
                  : ''
              }
              <button type="button" id="hero-open-priority-btn" class="btn btn-secondary btn-sm">
                ${escapeHtml(tt('today.managePriority'))}
              </button>
            </div>
          </div>
        </div>`
      : '';

    const dueNoticeHtml =
      dueIncomes.length > 0
        ? `<div class="due-income-mini" id="hero-due-notice">
            <span>${tt('today.dueIncomeHtml', { title: escapeHtml(dueIncomes[0].title), amount: formatMoney(dueIncomes[0].amountTry, state) })}</span>
            <button type="button" class="btn btn-secondary btn-sm" id="go-due-income-btn">${escapeHtml(tt('today.checkBtn'))}</button>
          </div>`
        : '';

    const smartBackupGuard =
      App.Backup && App.Backup.getSmartBackupReminder
        ? App.Backup.getSmartBackupReminder(state)
        : { shouldNotify: false, message: '' };
    const backupGuardStripHtml = smartBackupGuard.shouldNotify
      ? `<div class="backup-guard-strip" role="status">
          <span class="backup-guard-text">💾 ${escapeHtml(smartBackupGuard.message)}</span>
          <div class="backup-guard-actions">
            <button type="button" id="ov-bkp-vault-btn" class="btn btn-primary btn-sm">🔒 ${escapeHtml(tt('today.encryptedBackupBtn'))}</button>
            <button type="button" id="ov-bkp-json-btn" class="btn btn-secondary btn-sm">${escapeHtml(tt('today.downloadJsonBtn'))}</button>
            <button type="button" id="ov-bkp-snooze-btn" class="tag-reset-btn">${escapeHtml(tt('today.snooze7dBtn'))}</button>
          </div>
        </div>`
      : '';

    container.innerHTML = `
      ${focusSwitcherHtml}
      ${backupGuardStripHtml}
      ${onboardingCardHtml}

      <section class="hero-budget-card status-${health.level}">
        <div class="hero-top-row">
          <div class="hero-status-group">
            <span class="hero-kicker">${escapeHtml(tt('overview.liveStatus'))}</span>
            <span class="health-pill ${health.level}">${escapeHtml(health.badge)}</span>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <button type="button" id="go-income-btn" class="hero-payday-pill">
              ${renderIcon('calendar', 14)}
              <span>${escapeHtml(nextInPillText)}</span>
            </button>
          </div>
        </div>

        <!-- 3 Temel Soru Tek Bakışta -->
        <div class="hero-three-questions">
          <div class="hero-balance-box primary">
            <span class="hero-balance-label">${escapeHtml(tt('overview.qCashOnHand'))}</span>
            <strong class="hero-balance-num" style="${cashOnHandTry < 0 ? 'color:var(--danger);' : ''}">
              ${formatMoney(cashOnHandTry, state)}
            </strong>
            <span class="hero-balance-sub">${escapeHtml(tt('overview.qCashSub'))}</span>
          </div>

          <div class="hero-balance-box secondary">
            <span class="hero-balance-label">${escapeHtml(tt('overview.qNextBill'))}</span>
            <strong class="hero-balance-num" style="${nextOutflow || hasUpcomingBills ? 'color:var(--warning);' : ''}">
              ${escapeHtml(nextBillMain)}
            </strong>
            <span class="hero-balance-sub">${escapeHtml(nextBillSub)}</span>
          </div>

          <div class="hero-balance-box flex-box">
            <span class="hero-balance-label">${escapeHtml(tt('overview.qFlex'))}</span>
            <strong class="hero-balance-num" style="${freeAfterUpcomingTry < 0 ? 'color:var(--danger);' : 'color:var(--success);'}">
              ${formatMoney(freeAfterUpcomingTry, state)}
            </strong>
            <span class="hero-balance-sub">
              ${escapeHtml(tt('overview.qFlexDaily', { amount: formatMoney(dailySafeLimitTry, state) }))}${hasExpected ? ' · ' + escapeHtml(tt('overview.qFlexExpected', { amount: formatMoney(expectedIncomeTry, state) })) : ''}
            </span>
          </div>
        </div>

        ${
          bufferBal > 0 || hasExpected
            ? `<div class="hero-real-strip">
                ${hasExpected ? `<span>${escapeHtml(tt('overview.projectedWithExpected'))}: <strong>${formatMoney(projectedRemainingTry, state)}</strong></span>` : ''}
                ${bufferBal > 0 ? `<span>${escapeHtml(tt('overview.bufferJar'))}: <strong style="color:#0d9488;">${formatMoney(bufferBal, state)}</strong></span>` : ''}
              </div>`
            : ''
        }

        <div class="hero-stats-strip">
          <button type="button" id="hero-income-stat" class="hero-stat-box">
            <span class="hero-stat-label">${escapeHtml(hasExpected ? tt('overview.receivedTotalIncome') : tt('overview.totalIncome'))}</span>
            <strong class="hero-stat-val income">${formatMoney(receivedIncomeTry, state)}</strong>
            ${
              hasExpected
                ? `<span class="hero-stat-sub">${escapeHtml(tt('overview.totalIncome'))}: ${formatMoney(totalIncomeTry, state)}</span>`
                : ''
            }
          </button>
          <div class="hero-stat-divider"></div>
          <div class="hero-stat-box">
            <span class="hero-stat-label">${escapeHtml(tt('overview.paidUpcomingExpense'))}</span>
            <strong class="hero-stat-val expense">${formatMoney(totalExpensesTry, state)}</strong>
            <span class="hero-stat-sub">${escapeHtml(tt('overview.paidLabel'))}: ${formatMoney(payBreak.paidTry, state)} · ${escapeHtml(tt('overview.upcomingLabel'))}: ${formatMoney(payBreak.upcomingTry, state)}</span>
          </div>
        </div>

        <div class="hero-pace-block">
          <div class="hero-pace-labels">
            <span>${escapeHtml(tt('overview.spendLabel'))}: <strong>${health.rawSpendPct || 0}%</strong></span>
            <span>${escapeHtml(tt('overview.cycleProgress'))}: <strong>${health.cycleProgressPct}%</strong></span>
          </div>
          <div class="pace-track">
            <div class="pace-fill status-${health.level}" style="width:${health.spendPct}%;"></div>
            ${paceMarkerHtml}
          </div>
          <div class="hero-pace-insight">
            <strong>${escapeHtml(health.headline)}</strong>
            <span>${escapeHtml(health.detail)}</span>
          </div>
        </div>
        ${dueNoticeHtml}
        ${estFlowHtml}
        ${memoryBannerHtml}
        ${heroGapHtml}
      </section>

      <section id="quick-entry-mount" class="card quick-entry-card"></section>
      <div id="compact-sim-mount" style="margin-bottom:14px;"></div>

      <section id="visualizations-mount" class="card"></section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${renderIcon('wallet', 18)} ${escapeHtml(tt('overview.expensesTitle'))}</h2>
            <p class="card-subtitle">${escapeHtml(tt('overview.expensesSub'))}</p>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            ${
              state.expenses.length === 0
                ? `<button type="button" id="open-cat-limits-btn" class="btn btn-secondary btn-sm">${renderIcon('target', 14)} ${escapeHtml(tt('overview.limitsBtn'))}${catLimits && catLimits.count > 0 ? ` (${catLimits.count})` : ''}</button>`
                : ''
            }
            <button type="button" id="add-expense-btn" class="btn btn-primary btn-sm">
              ${renderIcon('plus', 16)}
              ${escapeHtml(tt('overview.addExpenseBtn'))}
            </button>
          </div>
        </div>

        ${tagSummaryHtml}
        ${catLimitsStripHtml}
        ${searchAndFilterBarHtml}
        <div id="exp-list-slot">${expenseListHtml}</div>
      </section>
    `;

    bindFocusSwitcher(container);

    const qeMount = container.querySelector('#quick-entry-mount');
    if (qeMount && App.Features.QuickEntryBar) {
      App.Features.QuickEntryBar.renderQuickEntryBar(qeMount);
    }

    const compactSimMount = container.querySelector('#compact-sim-mount');
    if (compactSimMount && App.Features.SimulatorModule && App.Features.SimulatorModule.renderCompactSimulatorStrip) {
      App.Features.SimulatorModule.renderCompactSimulatorStrip(compactSimMount);
    }

    const vizMount = container.querySelector('#visualizations-mount');
    if (vizMount && App.Features.Visualizations) {
      App.Features.Visualizations.renderVisualizationsSection(vizMount);
    }

    container.querySelector('#go-income-btn').addEventListener('click', () => {
      if (typeof onNavigateTab === 'function') onNavigateTab('income');
    });

    function resetAllExpFilters() {
      activeCategoryFilter = 'ALL';
      activeTagFilter = 'ALL';
      activeStatusFilter = 'ALL';
      activeSearchQuery = '';
      visibleExpenseLimit = 30;
      renderExpensesView(container, onNavigateTab);
    }

    function bindExpenseListRowActions(scopeEl) {
      if (!scopeEl) return;
      scopeEl.querySelectorAll('[data-action="toggle-exp-status"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          App.Store.toggleExpenseStatus(btn.dataset.id);
        });
      });
      scopeEl.querySelectorAll('[data-action="edit-exp"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const exp = state.expenses.find((e) => e.id === btn.dataset.id);
          if (exp) openExpenseModal(exp);
        });
      });
      scopeEl.querySelectorAll('[data-action="delete-exp"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const removed = App.Store.deleteExpense(btn.dataset.id);
          if (!removed) return;
          App.UI.showToast(tt('overview.expenseDeleted'), {
            actionLabel: tt('common.undo'),
            duration: 5000,
            onAction: () => {
              App.Store.restoreExpense(removed.item, removed.index);
              App.UI.showToast(tt('overview.expenseRestored'));
            },
          });
        });
      });
      const loadMoreBtn = scopeEl.querySelector('#load-more-expenses-btn');
      if (loadMoreBtn) {
        loadMoreBtn.addEventListener('click', () => {
          visibleExpenseLimit += 30;
          updateExpenseListOnly();
        });
      }
      const inlineClearBtn = scopeEl.querySelector('[data-exp-clear-inline]');
      if (inlineClearBtn) {
        inlineClearBtn.addEventListener('click', resetAllExpFilters);
      }
    }

    function bindFilterSummaryActions() {
      const clearBtn = container.querySelector('#exp-filter-clear-btn');
      if (clearBtn) {
        clearBtn.addEventListener('click', resetAllExpFilters);
      }
    }

    function updateExpenseListOnly() {
      const listSlot = container.querySelector('#exp-list-slot');
      const sumSlot = container.querySelector('#exp-filter-summary-slot');
      if (!listSlot) {
        renderExpensesView(container, onNavigateTab);
        return;
      }
      const res = computeFilteredExpenses();
      if (sumSlot) {
        sumSlot.innerHTML = res.active
          ? `<div class="exp-filter-summary">
              <span>${escapeHtml(tt('overview.showingFiltered', { count: res.list.length, sum: formatMoney(res.sumTry, state) }))}</span>
              <button type="button" id="exp-filter-clear-btn" class="tag-reset-btn">${escapeHtml(tt('overview.filterClear'))}</button>
            </div>`
          : '';
        bindFilterSummaryActions();
      }
      container.querySelectorAll('[data-exp-quick="ALL"]').forEach((b) => {
        b.classList.toggle('active', !res.active);
      });
      listSlot.innerHTML = buildExpenseListMarkup(res.list, res.active);
      bindExpenseListRowActions(listSlot);
    }

    const expSearchInput = container.querySelector('#exp-search-input');
    if (expSearchInput) {
      expSearchInput.addEventListener('input', () => {
        activeSearchQuery = expSearchInput.value;
        visibleExpenseLimit = 30;
        updateExpenseListOnly();
      });
    }

    const openLimitsBtn = container.querySelector('#open-cat-limits-btn');
    if (openLimitsBtn) {
      openLimitsBtn.addEventListener('click', () => openCategoryLimitsModal());
    }

    container.querySelectorAll('[data-limit-cat-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.limitCatFilter;
        activeCategoryFilter = activeCategoryFilter === cid ? 'ALL' : cid;
        visibleExpenseLimit = 30;
        renderExpensesView(container, onNavigateTab);
      });
    });

    const expCatSel = container.querySelector('#exp-cat-filter-sel');
    if (expCatSel) {
      expCatSel.addEventListener('change', () => {
        activeCategoryFilter = expCatSel.value || 'ALL';
        visibleExpenseLimit = 30;
        renderExpensesView(container, onNavigateTab);
      });
    }

    container.querySelectorAll('[data-exp-quick="ALL"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategoryFilter = 'ALL';
        activeTagFilter = 'ALL';
        activeStatusFilter = 'ALL';
        activeSearchQuery = '';
        visibleExpenseLimit = 30;
        renderExpensesView(container, onNavigateTab);
      });
    });

    container.querySelectorAll('[data-exp-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.expStatus;
        activeStatusFilter = activeStatusFilter === next ? 'ALL' : next;
        visibleExpenseLimit = 30;
        renderExpensesView(container, onNavigateTab);
      });
    });

    bindFilterSummaryActions();

    container.querySelectorAll('[data-tag-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.tagFilter;
        activeTagFilter = activeTagFilter === next && next !== 'ALL' ? 'ALL' : next;
        renderExpensesView(container, onNavigateTab);
      });
    });

    container.querySelector('#hero-income-stat').addEventListener('click', () => {
      if (typeof onNavigateTab === 'function') onNavigateTab('income');
    });

    const onbWizardBtn = container.querySelector('#onb-wizard-start-btn');
    if (onbWizardBtn && App.Features.OnboardingWizard) {
      onbWizardBtn.addEventListener('click', () => {
        App.Features.OnboardingWizard.openWizard({ force: true });
      });
    }

    const onbManualBtn = container.querySelector('#onb-manual-btn');
    if (onbManualBtn) {
      onbManualBtn.addEventListener('click', () => {
        if (typeof onNavigateTab === 'function') onNavigateTab('income');
      });
    }

    container.querySelectorAll('[data-quick-start]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.applyLifeProfile(btn.dataset.quickStart, 'full_sample');
        App.UI.showToast(tt('today.presetLoadedToast'));
      });
    });

    const drawBufBtn = container.querySelector('#hero-draw-buffer-btn');
    if (drawBufBtn && canCoverFromBuffer > 0) {
      drawBufBtn.addEventListener('click', () => {
        App.Store.withdrawFromBuffer(canCoverFromBuffer, tt('today.bufferSupportNote', { title: gap.triggerTitle }));
        App.UI.showToast(tt('today.bufferDrawnToast'));
      });
    }

    const openPrioBtn = container.querySelector('#hero-open-priority-btn');
    if (openPrioBtn && App.Features.PriorityModule) {
      openPrioBtn.addEventListener('click', () => {
        App.Features.PriorityModule.openPriorityModal();
      });
    }

    const goDueBtn = container.querySelector('#go-due-income-btn');
    if (goDueBtn) {
      goDueBtn.addEventListener('click', () => {
        if (typeof onNavigateTab === 'function') onNavigateTab('income');
      });
    }

    container.querySelector('#add-expense-btn').addEventListener('click', () => {
      openExpenseModal(null);
    });

    const ovBkpVault = container.querySelector('#ov-bkp-vault-btn');
    if (ovBkpVault) {
      ovBkpVault.addEventListener('click', () => {
        if (App.CryptoBackup) App.CryptoBackup.openExportEncryptedModal();
      });
    }
    const ovBkpJson = container.querySelector('#ov-bkp-json-btn');
    if (ovBkpJson) {
      ovBkpJson.addEventListener('click', () => {
        App.Backup.exportJson();
        App.UI.showToast(tt('today.jsonBackupToast'));
      });
    }
    const ovBkpSnooze = container.querySelector('#ov-bkp-snooze-btn');
    if (ovBkpSnooze) {
      ovBkpSnooze.addEventListener('click', () => {
        App.Store.snoozeBackupReminder(7);
        App.UI.showToast(tt('today.backupSnoozedToast'));
      });
    }

    const emptyAddExpBtn = container.querySelector('#empty-add-exp-btn');
    if (emptyAddExpBtn) {
      emptyAddExpBtn.addEventListener('click', () => openExpenseModal(null));
    }

    container.querySelectorAll('[data-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeCategoryFilter = chip.dataset.filter;
        if (activeCategoryFilter === 'ALL') activeTagFilter = 'ALL';
        visibleExpenseLimit = 30;
        renderExpensesView(container, onNavigateTab);
      });
    });

    bindExpenseListRowActions(container.querySelector('#exp-list-slot'));
  }

  function bindFocusSwitcher(container) {
    container.querySelectorAll('[data-focus-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.setFocusView(btn.dataset.focusView);
      });
    });
  }

  function openExpenseModal(existingExpense) {
    const state = App.Store.getState();
    const isEdit = Boolean(existingExpense);
    const { escapeHtml } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const catLabel = (c) => (App.I18n ? App.I18n.translateCategoryName(c) : c ? c.name : '');
    const tagLabel = (tg) => (App.I18n ? App.I18n.translateTagName(tg) : tg ? tg.name : '');
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = currencyMeta.code === 'TRY' ? tt('appShell.currTRY') : currencyMeta.label;
    const selectedCatId = existingExpense
      ? existingExpense.categoryId
      : state.categories[0].id;

    const catOptions = state.categories
      .map(
        (c) =>
          `<option value="${c.id}" ${c.id === selectedCatId ? 'selected' : ''}>${escapeHtml(catLabel(c))}</option>`
      )
      .join('');

    const selectedTagId = existingExpense ? existingExpense.tagId || '' : '';
    const tagOptions =
      `<option value="">${escapeHtml(tt('expModal.noTag'))}</option>` +
      (state.tags || [])
        .map(
          (t) =>
            `<option value="${t.id}" ${t.id === selectedTagId ? 'selected' : ''}>${escapeHtml(tagLabel(t))}</option>`
        )
        .join('');

    const selectedAccountId = existingExpense ? existingExpense.accountId || '' : '';
    const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
    const accountOptions =
      `<option value="">${escapeHtml(tt('expModal.noAccount'))}</option>` +
      (state.accounts || [])
        .map(
          (a) =>
            `<option value="${a.id}" ${a.id === selectedAccountId ? 'selected' : ''}>${accIcons[a.type] || '🏦'} ${escapeHtml(a.name)}</option>`
        )
        .join('');

    const html = `
      <form id="expense-form" class="form-grid">
        <div class="field">
          <label for="exp-title">${escapeHtml(tt('expModal.titleLabel'))}</label>
          <input
            id="exp-title"
            class="input"
            type="text"
            placeholder="${escapeHtml(tt('expModal.titlePlaceholder'))}"
            required
            value="${existingExpense ? escapeHtml(existingExpense.title) : ''}"
          />
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="exp-amount">${escapeHtml(tt('expModal.amountLabel', { curr: currDisp }))}</label>
            <input
              id="exp-amount"
              class="input"
              type="number"
              min="0.01"
              step="any"
              placeholder="${escapeHtml(tt('expModal.amountPlaceholder'))}"
              required
              value="${existingExpense ? App.Utils.formatInputNumber(existingExpense.amountTry, state) : ''}"
            />
            <span id="exp-amount-preview" class="hint-text" style="font-size:0.74rem; min-height:1em;"></span>
          </div>
          <div class="field">
            <label for="exp-date">${escapeHtml(tt('expModal.dateLabel'))}</label>
            <input
              id="exp-date"
              class="input"
              type="date"
              required
              value="${existingExpense ? existingExpense.date : App.Utils.getTodayIso()}"
            />
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="exp-cat">${escapeHtml(tt('expModal.categoryLabel'))}</label>
            <select id="exp-cat" class="select">${catOptions}</select>
          </div>
          <div class="field">
            <label for="exp-tag">${escapeHtml(tt('expModal.tagLabel'))}</label>
            <select id="exp-tag" class="select">${tagOptions}</select>
          </div>
        </div>

        <div class="form-grid cols-2">
          <div class="field">
            <label for="exp-status">${escapeHtml(tt('expModal.statusLabel'))}</label>
            <select id="exp-status" class="select">
              <option value="paid" ${!existingExpense || existingExpense.status !== 'upcoming' ? 'selected' : ''}>✓ ${escapeHtml(tt('common.paid'))}</option>
              <option value="upcoming" ${existingExpense && existingExpense.status === 'upcoming' ? 'selected' : ''}>⏳ ${escapeHtml(tt('expModal.statusUpcoming'))}</option>
            </select>
          </div>
          <div class="field">
            <label for="exp-priority">${escapeHtml(tt('expModal.priorityLabel'))}</label>
            <select id="exp-priority" class="select">
              <option value="critical" ${existingExpense && existingExpense.priority === 'critical' ? 'selected' : ''}>${escapeHtml(tt('expModal.priorityCritical'))}</option>
              <option value="flexible" ${!existingExpense || existingExpense.priority !== 'critical' ? 'selected' : ''}>${escapeHtml(tt('expModal.priorityFlexible'))}</option>
            </select>
          </div>
        </div>

        <div class="field">
          <label for="exp-account">${escapeHtml(tt('expModal.accountLabel'))}</label>
          <select id="exp-account" class="select">${accountOptions}</select>
          <span class="hint-text" style="font-size:0.74rem;">
            ${escapeHtml(
              (state.accounts || []).length > 0
                ? tt('expModal.accountHintHas')
                : tt('expModal.accountHintEmpty')
            )}
          </span>
        </div>

        ${
          !isEdit
            ? `<div class="field hidden" id="exp-cc-inst-wrap">
                <label>${escapeHtml(tt('expModal.installmentLabel'))}</label>
                <div class="cc-inst-chips-row" role="group" aria-label="${escapeHtml(tt('expModal.installmentAria'))}">
                  <button type="button" class="cc-inst-chip active" data-inst-pick="1">${escapeHtml(tt('expModal.installmentSingle'))}</button>
                  <button type="button" class="cc-inst-chip" data-inst-pick="2">2</button>
                  <button type="button" class="cc-inst-chip" data-inst-pick="3">3</button>
                  <button type="button" class="cc-inst-chip" data-inst-pick="6">6</button>
                  <button type="button" class="cc-inst-chip" data-inst-pick="9">9</button>
                  <button type="button" class="cc-inst-chip" data-inst-pick="12">12</button>
                  <input
                    id="exp-cc-inst-custom"
                    class="input cc-inst-custom"
                    type="number"
                    min="2"
                    max="36"
                    step="1"
                    placeholder="${escapeHtml(tt('expModal.installmentCustom'))}"
                    aria-label="${escapeHtml(tt('expModal.installmentCustomAria'))}"
                  />
                </div>
                <input id="exp-cc-installments" type="hidden" value="1" />
                <span id="exp-cc-inst-preview" class="cc-inst-preview">
                  ${escapeHtml(tt('expModal.instPreviewSingle'))}
                </span>
              </div>`
            : ''
        }

        <div class="field">
          <label for="exp-new-tag">${escapeHtml(tt('expModal.newTagLabel'))}</label>
          <input
            id="exp-new-tag"
            class="input"
            type="text"
            placeholder="${escapeHtml(tt('expModal.newTagPlaceholder'))}"
          />
        </div>

        <div class="field">
          <label for="exp-note">${escapeHtml(tt('expModal.noteLabel'))}</label>
          <input
            id="exp-note"
            class="input"
            type="text"
            placeholder="${escapeHtml(tt('expModal.notePlaceholder'))}"
            value="${existingExpense ? escapeHtml(existingExpense.note || '') : ''}"
          />
        </div>

        <label class="exp-opt-toggle-row">
          <input id="exp-is-recurring" type="checkbox" ${existingExpense && existingExpense.isRecurring ? 'checked' : ''} />
          <span>🔁 <strong>${escapeHtml(tt('expModal.recurringTitle'))}</strong> <small class="hint-text">${escapeHtml(tt('expModal.recurringHint'))}</small></span>
        </label>

        ${
          !isEdit
            ? `<div class="exp-split-box">
                <label class="exp-opt-toggle-row">
                  <input id="exp-split-toggle" type="checkbox" />
                  <span>🤝 <strong>${escapeHtml(tt('expModal.splitTitle'))}</strong> <small class="hint-text">${escapeHtml(tt('expModal.splitHint'))}</small></span>
                </label>
                <div id="exp-split-fields" class="form-grid cols-2 hidden" style="margin-top:8px;">
                  <div class="field">
                    <label for="exp-split-amount">${escapeHtml(tt('expModal.splitAmountLabel', { curr: currDisp }))}</label>
                    <input id="exp-split-amount" class="input" type="number" min="0.01" step="any" placeholder="${escapeHtml(tt('expModal.splitAmountPlaceholder'))}" />
                  </div>
                  <div class="field">
                    <label for="exp-split-who">${escapeHtml(tt('expModal.splitWhoLabel'))}</label>
                    <input id="exp-split-who" class="input" type="text" placeholder="${escapeHtml(tt('expModal.splitWhoPlaceholder'))}" />
                  </div>
                </div>
              </div>`
            : ''
        }

        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="exp-cancel-btn" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(isEdit ? tt('common.update') : tt('expModal.submitAdd'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(
      isEdit ? tt('expModal.modalEdit') : tt('expModal.modalAdd'),
      html,
      (root, close) => {
        root.querySelector('#exp-cancel-btn').addEventListener('click', close);

        // Tutar alanı için canlı binlik ayırıcılı önizleme (sıfır hatasını önler)
        const amtInputMain = root.querySelector('#exp-amount');
        const amtPrevEl = root.querySelector('#exp-amount-preview');
        function syncAmountPreview() {
          if (!amtInputMain || !amtPrevEl) return;
          const v = parseFloat(amtInputMain.value);
          if (Number.isFinite(v) && v > 0) {
            const tryVal = App.Utils.toTry(v, state.currency, state.rates);
            amtPrevEl.textContent = '= ' + App.Utils.formatMoney(tryVal, state, { unmasked: true });
          } else {
            amtPrevEl.textContent = '';
          }
        }
        if (amtInputMain) {
          amtInputMain.addEventListener('input', syncAmountPreview);
          syncAmountPreview();
        }

        // Ortak masraf -> Alacaklarım köprüsü
        if (!isEdit) {
          const splitChk = root.querySelector('#exp-split-toggle');
          const splitFields = root.querySelector('#exp-split-fields');
          const splitAmtInp = root.querySelector('#exp-split-amount');
          if (splitChk && splitFields) {
            splitChk.addEventListener('change', () => {
              const on = splitChk.checked;
              splitFields.classList.toggle('hidden', !on);
              if (on && splitAmtInp && !splitAmtInp.value && amtInputMain) {
                const v = parseFloat(amtInputMain.value);
                if (Number.isFinite(v) && v > 0) {
                  splitAmtInp.value = String(Math.round((v / 2) * 100) / 100);
                }
              }
            });
          }
        }

        // Kredi kartı seçildiğinde isteğe bağlı Taksit çip satırını göster ve canlı blokeyi hesapla
        if (!isEdit) {
          const accSel = root.querySelector('#exp-account');
          const instWrap = root.querySelector('#exp-cc-inst-wrap');
          const instHidden = root.querySelector('#exp-cc-installments');
          const instCustom = root.querySelector('#exp-cc-inst-custom');
          const instPrev = root.querySelector('#exp-cc-inst-preview');
          const amtInp = root.querySelector('#exp-amount');
          const ccIdSet = new Set(
            (state.accounts || []).filter((a) => a.type === 'credit_card').map((a) => a.id)
          );

          function syncChipStates(cnt) {
            root.querySelectorAll('[data-inst-pick]').forEach((b) => {
              b.classList.toggle('active', parseInt(b.dataset.instPick, 10) === cnt);
            });
          }

          function syncCcInstallmentUi() {
            if (!accSel || !instWrap || !instHidden) return;
            const isCard = ccIdSet.has(accSel.value);
            instWrap.classList.toggle('hidden', !isCard);
            if (!isCard) {
              instHidden.value = '1';
              if (instCustom) instCustom.value = '';
              syncChipStates(1);
              return;
            }
            const cnt = Math.min(36, Math.max(1, parseInt(instHidden.value, 10) || 1));
            const rawVal = parseFloat(amtInp ? amtInp.value : '') || 0;
            syncChipStates(cnt);
            if (instPrev) {
              if (cnt > 1 && rawVal > 0) {
                const totalTry = App.Utils.toTry(rawVal, state.currency, state.rates);
                const monthlyTry = Math.round((totalTry / cnt) * 100) / 100;
                instPrev.textContent = tt('expModal.instPreviewMulti', {
                  count: cnt,
                  monthly: App.Utils.formatMoney(monthlyTry, state, { unmasked: true }),
                  total: App.Utils.formatMoney(totalTry, state, { unmasked: true }),
                });
              } else if (cnt > 1) {
                instPrev.textContent = tt('expModal.instPreviewNoAmt', { count: cnt });
              } else {
                instPrev.textContent = tt('expModal.instPreviewSingle');
              }
            }
          }

          root.querySelectorAll('[data-inst-pick]').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (!instHidden) return;
              instHidden.value = btn.dataset.instPick;
              if (instCustom) instCustom.value = '';
              syncCcInstallmentUi();
            });
          });
          if (instCustom) {
            instCustom.addEventListener('input', () => {
              if (!instHidden) return;
              const v = parseInt(instCustom.value, 10);
              if (Number.isFinite(v) && v >= 2) {
                instHidden.value = String(Math.min(36, v));
              } else if (!instCustom.value) {
                instHidden.value = '1';
              }
              syncCcInstallmentUi();
            });
          }

          if (accSel) accSel.addEventListener('change', syncCcInstallmentUi);
          if (amtInp) amtInp.addEventListener('input', syncCcInstallmentUi);
          syncCcInstallmentUi();
        }

        root.querySelector('#expense-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = root.querySelector('#exp-title').value;
          const rawAmount = parseFloat(root.querySelector('#exp-amount').value);
          const date = root.querySelector('#exp-date').value;
          const categoryId = root.querySelector('#exp-cat').value;
          const note = root.querySelector('#exp-note').value;
          const status = root.querySelector('#exp-status').value;
          const priority = root.querySelector('#exp-priority').value;
          const accountId = root.querySelector('#exp-account') ? root.querySelector('#exp-account').value : '';
          const isRecurring = Boolean(root.querySelector('#exp-is-recurring') && root.querySelector('#exp-is-recurring').checked);
          const instCount = !isEdit && root.querySelector('#exp-cc-installments')
            ? parseInt(root.querySelector('#exp-cc-installments').value, 10) || 1
            : 1;
          const splitOn = Boolean(!isEdit && root.querySelector('#exp-split-toggle') && root.querySelector('#exp-split-toggle').checked);
          const rawSplitAmt = splitOn && root.querySelector('#exp-split-amount') ? parseFloat(root.querySelector('#exp-split-amount').value) : 0;
          const splitWho = splitOn && root.querySelector('#exp-split-who') ? root.querySelector('#exp-split-who').value.trim() : '';
          let tagId = root.querySelector('#exp-tag').value;
          const newTagName = root.querySelector('#exp-new-tag').value.trim();

          if (!(rawAmount > 0)) return;
          if (newTagName) {
            const createdTag = App.Store.addCustomTag(newTagName);
            if (createdTag) tagId = createdTag.id;
          }

          const amountTry = App.Utils.toTry(rawAmount, state.currency, state.rates);
          const payload = { title, amountTry, date, categoryId, note, tagId, status, priority, accountId, isRecurring };

          if (isEdit) {
            App.Store.updateExpense(existingExpense.id, payload);
            App.UI.showToast(tt('expModal.updatedToast'));
          } else if (instCount > 1 && accountId && App.Store.addCreditCardInstallmentPurchase) {
            const res = App.Store.addCreditCardInstallmentPurchase({
              ...payload,
              installmentCount: instCount,
            });
            if (res) {
              App.UI.showToast(
                tt('expModal.instAddedToast', {
                  count: res.count,
                  monthly: App.Utils.formatMoney(res.monthlyTry, App.Store.getState()),
                }),
                {
                  actionLabel: tt('common.undo'),
                  duration: 5000,
                  onAction: () => {
                    App.Store.undoCreditCardInstallmentPurchase(res.undo);
                    App.UI.showToast(tt('expModal.instUndoneToast'));
                  },
                }
              );
            } else {
              App.Store.addExpense(payload);
              App.UI.showToast(tt('expModal.addedToast'));
            }
          } else {
            App.Store.addExpense(payload);
            const addedExp = (App.Store.getState().expenses || [])[0];
            if (splitOn && Number.isFinite(rawSplitAmt) && rawSplitAmt > 0 && App.Store.addReceivable) {
              const splitTry = App.Utils.toTry(rawSplitAmt, state.currency, state.rates);
              const recTitle = splitWho || tt('expModal.sharedRecTitle', { title: title.trim() || tt('expModal.sharedExpenseDefault') });
              const addedRec = App.Store.addReceivable({ title: recTitle, amountTry: splitTry, expectedDate: '' });
              App.UI.showToast(
                tt('expModal.addedWithSplitToast', { amount: App.Utils.formatMoney(splitTry, App.Store.getState()) }),
                {
                  actionLabel: tt('common.undo'),
                  duration: 5000,
                  onAction: () => {
                    if (addedExp) App.Store.deleteExpense(addedExp.id);
                    if (addedRec) App.Store.deleteReceivable(addedRec.id);
                    App.UI.showToast(tt('expModal.splitUndoneToast'));
                  },
                }
              );
            } else {
              App.UI.showToast(tt('expModal.addedToast'));
            }
          }
          close();
        });
      }
    );
  }

  function openCategoryLimitsModal() {
    const state = App.Store.getState();
    const { escapeHtml, formatInputNumber, toTry } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const catLabel = (c) => (App.I18n ? App.I18n.translateCategoryName(c) : c ? c.name : '');
    const currencyMeta = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = currencyMeta.code === 'TRY' ? tt('appShell.currTRY') : currencyMeta.label;
    const limits = state.categoryLimits || {};

    const rowsHtml = (state.categories || [])
      .map((cat) => {
        const limTry = Number(limits[cat.id]) || 0;
        return `
          <div class="cat-limit-modal-row">
            <div class="cat-limit-modal-info">
              <span class="cat-badge-icon sm" style="background:${escapeHtml(cat.color)};">${renderIcon(cat.icon, 14)}</span>
              <span class="cat-limit-modal-name">${escapeHtml(catLabel(cat))}</span>
            </div>
            <div class="cat-limit-modal-ctrl">
              <input
                type="number"
                min="0"
                step="any"
                class="input cat-limit-input"
                data-limit-cat-id="${cat.id}"
                placeholder="${escapeHtml(tt('limitsModal.noLimitPlaceholder'))}"
                value="${limTry > 0 ? formatInputNumber(limTry, state) : ''}"
              />
              <button type="button" class="btn-icon-sm cat-limit-clear-btn${limTry > 0 ? '' : ' is-empty'}" data-clear-limit="${cat.id}" title="${escapeHtml(tt('limitsModal.clearTitle'))}" tabindex="${limTry > 0 ? '0' : '-1'}" aria-hidden="${limTry > 0 ? 'false' : 'true'}">
                ${renderIcon('x', 14)}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const html = `
      <form id="cat-limits-form" class="form-grid" style="gap:10px;">
        <p class="hint-text" style="margin:0;">
          ${escapeHtml(tt('limitsModal.hint', { curr: currDisp }))}
        </p>
        <div class="cat-limits-modal-list">${rowsHtml}</div>
        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="cat-limits-cancel" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(tt('limitsModal.saveBtn'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(`🎯 ${tt('limitsModal.modalTitle')}`, html, (root, close) => {
      root.querySelector('#cat-limits-cancel').addEventListener('click', close);

      function syncClearBtn(catId) {
        const inp = root.querySelector(`[data-limit-cat-id="${catId}"]`);
        const btn = root.querySelector(`[data-clear-limit="${catId}"]`);
        if (!inp || !btn) return;
        const hasVal = String(inp.value || '').trim() !== '';
        btn.classList.toggle('is-empty', !hasVal);
        btn.setAttribute('tabindex', hasVal ? '0' : '-1');
        btn.setAttribute('aria-hidden', hasVal ? 'false' : 'true');
      }

      root.querySelectorAll('[data-limit-cat-id]').forEach((inp) => {
        inp.addEventListener('input', () => syncClearBtn(inp.dataset.limitCatId));
      });

      root.querySelectorAll('[data-clear-limit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.clearLimit;
          const inp = root.querySelector(`[data-limit-cat-id="${cid}"]`);
          if (inp) {
            inp.value = '';
            syncClearBtn(cid);
          }
        });
      });

      root.querySelector('#cat-limits-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const nextMap = {};
        root.querySelectorAll('[data-limit-cat-id]').forEach((inp) => {
          const raw = parseFloat(inp.value);
          if (Number.isFinite(raw) && raw > 0) {
            nextMap[inp.dataset.limitCatId] = toTry(raw, state.currency, state.rates);
          }
        });
        App.Store.setCategoryLimitsMap(nextMap);
        const count = Object.keys(nextMap).length;
        App.UI.showToast(count > 0 ? tt('limitsModal.savedToast', { count }) : tt('limitsModal.clearedToast'));
        close();
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.Expenses = { renderExpensesView, openExpenseModal, openCategoryLimitsModal };
})(window);
