/* ==========================================================================
   MaaşAkışı - Hedef Kavanozları Modülü (Özet -> Tampon & Plan)
   Hedef birikimleri selectorHub.js üzerinden izlenir, günlük esnekliği bozmaz.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const GOAL_ICONS = ['🎯', '✈️', '💻', '📱', '🚗', '🏠', '🛡️', '🎓', '🎁'];

  function openNewGoalModal(state) {
    const { escapeHtml, toTry } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = curr.code === 'TRY' ? tt('appShell.currTRY') : curr.label;

    const iconButtons = GOAL_ICONS.map(
      (ic, i) => `
      <button type="button" class="goal-icon-pick ${i === 0 ? 'active' : ''}" data-goal-icon="${ic}" aria-pressed="${i === 0 ? 'true' : 'false'}">${ic}</button>
    `
    ).join('');

    const html = `
      <form id="new-goal-form" class="form-grid">
        <div class="field">
          <label for="goal-title">${escapeHtml(tt('goals.nameLabel'))}</label>
          <input id="goal-title" class="input" type="text" required placeholder="${escapeHtml(tt('goals.namePlaceholder'))}" />
        </div>
        <div class="form-grid cols-2">
          <div class="field">
            <label for="goal-asset-type">${escapeHtml(tt('goals.assetTypeLabel'))}</label>
            <select id="goal-asset-type" class="select">
              <option value="TRY">${escapeHtml(tt('buffer.assetTry'))}</option>
              <option value="USD">${escapeHtml(tt('goals.assetUsd'))}</option>
              <option value="EUR">${escapeHtml(tt('goals.assetEur'))}</option>
              <option value="GOLD">${escapeHtml(tt('buffer.assetGold'))}</option>
            </select>
          </div>
          <div class="field">
            <label for="goal-target">${escapeHtml(tt('goals.targetLabel', { curr: currDisp }))}</label>
            <input id="goal-target" class="input" type="number" min="1" step="any" required placeholder="${escapeHtml(tt('goals.targetPlaceholder'))}" />
          </div>
        </div>
        <div class="form-grid cols-2">
          <div class="field">
            <label id="goal-saved-lbl" for="goal-saved">${escapeHtml(tt('goals.savedLabelDefault'))}</label>
            <input id="goal-saved" class="input" type="number" min="0" step="any" placeholder="0" />
          </div>
          <div class="field">
            <label for="goal-date">${escapeHtml(tt('goals.dateLabel'))}</label>
            <input id="goal-date" class="input" type="date" />
          </div>
        </div>
        <div class="field">
          <label>${escapeHtml(tt('goals.iconLabel'))}</label>
          <div class="goal-icon-row">${iconButtons}</div>
          <input id="goal-icon-val" type="hidden" value="${GOAL_ICONS[0]}" />
        </div>
        <div class="modal-actions">
          <button type="button" id="goal-cancel-btn" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(tt('goals.submitCreate'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(tt('goals.modalCreate'), html, (root, close) => {
      const hiddenIcon = root.querySelector('#goal-icon-val');
      root.querySelectorAll('[data-goal-icon]').forEach((btn) => {
        btn.addEventListener('click', () => {
          root.querySelectorAll('[data-goal-icon]').forEach((b) => {
            b.classList.remove('active');
            b.setAttribute('aria-pressed', 'false');
          });
          btn.classList.add('active');
          btn.setAttribute('aria-pressed', 'true');
          hiddenIcon.value = btn.dataset.goalIcon;
        });
      });

      const assetSel = root.querySelector('#goal-asset-type');
      const savedLbl = root.querySelector('#goal-saved-lbl');
      assetSel.addEventListener('change', () => {
        const t = assetSel.value;
        savedLbl.textContent =
          t === 'GOLD'
            ? tt('goals.savedLabelGold')
            : t === 'USD'
            ? tt('goals.savedLabelUsd')
            : t === 'EUR'
            ? tt('goals.savedLabelEur')
            : tt('goals.savedLabelDefault');
      });

      root.querySelector('#goal-cancel-btn').addEventListener('click', close);
      root.querySelector('#new-goal-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const title = root.querySelector('#goal-title').value.trim();
        const targetDisp = parseFloat(root.querySelector('#goal-target').value);
        const savedVal = parseFloat(root.querySelector('#goal-saved').value) || 0;
        const assetType = assetSel.value || 'TRY';
        const targetDate = root.querySelector('#goal-date').value || '';
        const icon = hiddenIcon.value || '🎯';

        if (!title || !(targetDisp > 0)) return;
        const latest = App.Store.getState();
        App.Store.addGoal({
          title,
          targetTry: toTry(targetDisp, latest.currency, latest.rates),
          savedTry: assetType === 'TRY' && savedVal > 0 ? toTry(savedVal, latest.currency, latest.rates) : 0,
          assetType,
          assetAmount: assetType !== 'TRY' && savedVal > 0 ? savedVal : 0,
          targetDate,
          icon,
        });
        App.UI.showToast(tt('goals.createdToast'));
        close();
      });
    });
  }

  function openGoalAdjustModal(goal, direction, state) {
    const { escapeHtml, formatMoney, toTry, formatAssetAmount } = App.Utils;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const curr = App.Defaults.CURRENCIES[state.currency] || App.Defaults.CURRENCIES.TRY;
    const currDisp = curr.code === 'TRY' ? tt('appShell.currTRY') : curr.label;
    const isAdd = direction === 'add';
    const at = goal.assetType || 'TRY';
    const liveSavedTry = App.Store.getGoalLiveSavedTry ? App.Store.getGoalLiveSavedTry(goal, state.rates) : Number(goal.savedTry) || 0;
    const remTry = Math.max(0, (Number(goal.targetTry) || 0) - liveSavedTry);
    const unitLabel =
      at === 'GOLD' ? tt('buffer.assetGold') : at === 'USD' ? tt('goals.assetUsd') : at === 'EUR' ? tt('goals.assetEur') : currDisp;

    const html = `
      <form id="goal-adj-form" class="form-grid">
        <div class="hint-text">
          <strong>${escapeHtml(goal.icon || '🎯')} ${escapeHtml(goal.title)}</strong> ·
          ${escapeHtml(tt('goals.savedPrefix'))} <strong>${at !== 'TRY' ? `${escapeHtml(formatAssetAmount(at, goal.assetAmount))} (${formatMoney(liveSavedTry, state)})` : formatMoney(liveSavedTry, state)}</strong> / ${formatMoney(goal.targetTry, state)}
          ${isAdd && remTry > 0 ? escapeHtml(tt('goals.remainingParen', { amount: formatMoney(remTry, state) })) : ''}
        </div>
        <div class="field">
          <label for="goal-adj-amount">${escapeHtml(isAdd ? tt('goals.adjAddLabel', { unit: unitLabel }) : tt('goals.adjSubLabel', { unit: unitLabel }))}</label>
          <input id="goal-adj-amount" class="input" type="number" min="0.01" step="any" required placeholder="${escapeHtml(at === 'GOLD' ? tt('goals.adjPlaceholderGold') : tt('goals.adjPlaceholderCash'))}" />
        </div>
        <div class="modal-actions">
          <button type="button" id="goal-adj-cancel" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(isAdd ? tt('goals.addShortBtn') : tt('goals.subShortBtn'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(isAdd ? tt('goals.modalAddFunds') : tt('goals.modalSubFunds'), html, (root, close) => {
      const inp = root.querySelector('#goal-adj-amount');
      if (inp) setTimeout(() => inp.focus(), 50);
      root.querySelector('#goal-adj-cancel').addEventListener('click', close);
      root.querySelector('#goal-adj-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const val = parseFloat(inp.value);
        if (!(val > 0)) return;
        const latest = App.Store.getState();
        if (at !== 'TRY') {
          App.Store.adjustGoalSaved(goal.id, 0, val * (isAdd ? 1 : -1));
        } else {
          const deltaTry = toTry(val, latest.currency, latest.rates) * (isAdd ? 1 : -1);
          App.Store.adjustGoalSaved(goal.id, deltaTry);
        }
        App.UI.showToast(isAdd ? tt('goals.addedFundsToast') : tt('goals.subbedFundsToast'));
        close();
      });
    });
  }

  function renderGoalsModule(container) {
    if (!container) return;
    const snap = App.Hub.getSnapshot();
    const state = snap.state;
    const summary = snap.goalsSummary || { count: 0, totalSavedTry: 0, totalTargetTry: 0, overallPct: 0 };
    const goals = Array.isArray(state.goals) ? state.goals : [];
    const { escapeHtml, formatMoney, formatDateTr } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

    const listHtml =
      goals.length === 0
        ? App.UI.renderEmptyState({
            iconName: 'target',
            title: tt('goals.emptyTitle'),
            desc: tt('goals.emptyDesc'),
            actionId: 'empty-add-goal-btn',
            actionLabel: tt('goals.emptyAction'),
            actionClass: 'btn-primary',
          })
        : `<div class="goals-grid">
            ${goals
              .map((g) => {
                const target = Math.max(1, Number(g.targetTry) || 1);
                const at = g.assetType || 'TRY';
                const saved = App.Store.getGoalLiveSavedTry
                  ? App.Store.getGoalLiveSavedTry(g, state.rates)
                  : Math.max(0, Number(g.savedTry) || 0);
                const pct = Math.min(100, Math.round((saved / target) * 100));
                const remaining = Math.max(0, target - saved);
                const done = remaining === 0;
                const dateNote = g.targetDate ? ` · ${escapeHtml(tt('goals.targetDatePrefix', { date: formatDateTr(g.targetDate) }))}` : '';
                const assetBadge =
                  at !== 'TRY'
                    ? `<span class="jar-asset-pill" style="margin-top:2px;">${escapeHtml(App.Utils.formatAssetAmount(at, g.assetAmount))}</span>`
                    : '';

                return `
                  <div class="goal-jar-card ${done ? 'completed' : ''}">
                    <div class="goal-jar-top">
                      <div class="goal-jar-title-wrap">
                        <span class="goal-jar-emoji" aria-hidden="true">${escapeHtml(g.icon || '🎯')}</span>
                        <div>
                          <div class="goal-jar-title">${escapeHtml(g.title)}</div>
                          <div class="item-meta">
                            ${formatMoney(saved, state)} / ${formatMoney(target, state)}${dateNote}
                          </div>
                          ${assetBadge}
                        </div>
                      </div>
                      <div class="goal-jar-head-right">
                        <span class="goal-pct-badge ${done ? 'done' : ''}">${escapeHtml(tt('appShell.pct', { pct }))}</span>
                        <button type="button" class="btn-icon-sm goal-del-btn" data-goal-del="${g.id}" title="${escapeHtml(tt('goals.deleteTitle'))}" aria-label="${escapeHtml(tt('goals.deleteTitle'))}">
                          ${renderIcon('trash', 14)}
                        </button>
                      </div>
                    </div>

                    <div class="goal-progress-track" aria-hidden="true">
                      <div class="goal-progress-fill ${done ? 'done' : ''}" style="width:${pct}%;"></div>
                    </div>

                    <div class="goal-jar-bottom">
                      <span class="item-meta">
                        ${done ? `<strong style="color:var(--success);">${escapeHtml(tt('goals.completedLabel'))}</strong>` : `${escapeHtml(tt('goals.remainingLabel'))} <strong>${formatMoney(remaining, state)}</strong>`}
                      </span>
                      <div class="goal-jar-actions">
                        <button type="button" class="btn btn-primary btn-sm goal-add-btn" data-goal-add="${g.id}">${escapeHtml(tt('goals.addShortBtn'))}</button>
                        <button type="button" class="btn btn-secondary btn-sm goal-sub-btn" data-goal-sub="${g.id}" ${saved <= 0 ? 'disabled' : ''}>${escapeHtml(tt('goals.subShortBtn'))}</button>
                      </div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>`;

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">${renderIcon('target', 18)} ${escapeHtml(tt('goals.title'))}</h2>
          <p class="card-subtitle">
            ${
              summary.count > 0
                ? escapeHtml(tt('goals.summarySub', { count: summary.count, saved: formatMoney(summary.totalSavedTry, state), target: formatMoney(summary.totalTargetTry, state), pct: summary.overallPct }))
                : escapeHtml(tt('goals.emptySub'))
            }
          </p>
        </div>
        <button type="button" id="btn-add-goal" class="btn btn-primary btn-sm">
          ${renderIcon('plus', 14)} ${escapeHtml(tt('goals.newBtn'))}
        </button>
      </div>
      ${listHtml}
    `;

    container.querySelector('#btn-add-goal').addEventListener('click', () => {
      openNewGoalModal(App.Store.getState());
    });
    const emptyGoalBtn = container.querySelector('#empty-add-goal-btn');
    if (emptyGoalBtn) {
      emptyGoalBtn.addEventListener('click', () => openNewGoalModal(App.Store.getState()));
    }

    container.querySelectorAll('[data-goal-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = (App.Store.getState().goals || []).find((x) => x.id === btn.dataset.goalAdd);
        if (g) openGoalAdjustModal(g, 'add', App.Store.getState());
      });
    });

    container.querySelectorAll('[data-goal-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = (App.Store.getState().goals || []).find((x) => x.id === btn.dataset.goalSub);
        if (g) openGoalAdjustModal(g, 'sub', App.Store.getState());
      });
    });

    container.querySelectorAll('[data-goal-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const removed = App.Store.deleteGoal(btn.dataset.goalDel);
        if (!removed) return;
        App.UI.showToast(tt('goals.deletedToast', { title: removed.item.title }), {
          actionLabel: tt('common.undo'),
          duration: 5000,
          onAction: () => {
            App.Store.restoreGoal(removed.item, removed.index);
            App.UI.showToast(tt('goals.restoredToast'));
          },
        });
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.GoalsModule = { renderGoalsModule };
})(window);
