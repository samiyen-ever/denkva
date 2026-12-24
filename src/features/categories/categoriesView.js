/* ==========================================================================
   MaaşAkışı - Kategori Yönetimi Modülü (Ekle / Sil / Ad / Renk / İkon)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderCategoriesView(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const trCat = App.I18n ? App.I18n.translateCategoryName : (c) => c.name;

    const totalsByCat = {};
    const countByCat = {};
    state.expenses.forEach((exp) => {
      totalsByCat[exp.categoryId] = (totalsByCat[exp.categoryId] || 0) + (Number(exp.amountTry) || 0);
      countByCat[exp.categoryId] = (countByCat[exp.categoryId] || 0) + 1;
    });

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${renderIcon('layers', 18)} ${escapeHtml(tt('categories.title'))}</h2>
            <p class="card-subtitle">${escapeHtml(tt('categories.subtitle'))}</p>
          </div>
          <button type="button" id="add-category-btn" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 16)}
            ${escapeHtml(tt('categories.newBtn'))}
          </button>
        </div>

        <div class="category-grid">
          ${state.categories
            .map((cat) => {
              const count = countByCat[cat.id] || 0;
              const sum = totalsByCat[cat.id] || 0;
              const displayName = trCat(cat);
              return `
                <div class="list-item">
                  <div class="list-item-left">
                    <span class="cat-badge-icon" style="background:${escapeHtml(cat.color)};">
                      ${renderIcon(cat.icon, 19)}
                    </span>
                    <div style="min-width:0;">
                      <div class="item-title">${escapeHtml(displayName)}</div>
                      <div class="item-meta">
                        ${count > 0 ? escapeHtml(tt('categories.expenseCount', { count, sum: formatMoney(sum, state) })) : escapeHtml(tt('categories.noExpensesYet'))}
                      </div>
                    </div>
                  </div>
                  <div class="list-item-right">
                    <button type="button" class="btn-icon-sm" data-action="edit-cat" data-id="${cat.id}" title="${escapeHtml(tt('common.edit'))}">
                      ${renderIcon('edit', 16)}
                    </button>
                    <button type="button" class="btn-icon-sm danger" data-action="delete-cat" data-id="${cat.id}" title="${escapeHtml(tt('common.delete'))}">
                      ${renderIcon('trash', 16)}
                    </button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `;

    container.querySelector('#add-category-btn').addEventListener('click', () => {
      openCategoryModal(null);
    });

    container.querySelectorAll('[data-action="edit-cat"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = state.categories.find((c) => c.id === btn.dataset.id);
        if (cat) openCategoryModal(cat);
      });
    });

    container.querySelectorAll('[data-action="delete-cat"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.categories.length <= 1) {
          App.UI.showToast(tt('categories.minOneToast'));
          return;
        }
        const cat = state.categories.find((c) => c.id === btn.dataset.id);
        if (!cat) return;
        const usedCount = countByCat[cat.id] || 0;
        const displayName = trCat(cat);
        const msg =
          usedCount > 0
            ? tt('categories.deleteConfirmUsed', { name: displayName, count: usedCount })
            : tt('categories.deleteConfirm', { name: displayName });
        if (global.confirm(msg)) {
          App.Store.deleteCategory(cat.id);
          App.UI.showToast(tt('categories.deletedToast'));
        }
      });
    });
  }

  function openCategoryModal(existingCategory) {
    const isEdit = Boolean(existingCategory);
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const trCat = App.I18n ? App.I18n.translateCategoryName : (c) => c.name;
    const { escapeHtml } = App.Utils;
    let selectedColor = existingCategory
      ? existingCategory.color
      : App.Defaults.CATEGORY_COLORS[0];
    let selectedIcon = existingCategory ? existingCategory.icon : 'tag';

    const swatchesHtml = App.Defaults.CATEGORY_COLORS.map(
      (color) => `
        <button
          type="button"
          class="swatch-btn ${color === selectedColor ? 'selected' : ''}"
          style="background:${color};"
          data-color="${color}"
          aria-label="${escapeHtml(tt('categories.colorLabel'))}"
        ></button>
      `
    ).join('');

    const iconsHtml = App.Defaults.CATEGORY_ICONS.map(
      (ic) => `
        <button
          type="button"
          class="icon-choice-btn ${ic.id === selectedIcon ? 'selected' : ''}"
          data-icon="${ic.id}"
          title="${escapeHtml(tt('appShell.icon_' + ic.id))}"
        >
          ${App.Icons.renderIcon(ic.id, 18)}
        </button>
      `
    ).join('');

    const html = `
      <form id="category-form" class="form-grid">
        <div class="field">
          <label for="cat-name-input">${escapeHtml(tt('categories.nameLabel'))}</label>
          <input
            id="cat-name-input"
            class="input"
            type="text"
            placeholder="${escapeHtml(tt('categories.namePlaceholder'))}"
            required
            value="${existingCategory ? escapeHtml(trCat(existingCategory)) : ''}"
          />
        </div>

        <div class="field">
          <label>${escapeHtml(tt('categories.colorLabel'))}</label>
          <div class="swatch-grid" id="cat-color-grid">${swatchesHtml}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(tt('categories.iconLabel'))}</label>
          <div class="icon-picker-grid" id="cat-icon-grid">${iconsHtml}</div>
        </div>

        <div class="modal-actions">
          <button type="button" id="cat-cancel-btn" class="btn btn-secondary">${escapeHtml(tt('common.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${escapeHtml(isEdit ? tt('common.update') : tt('categories.submitAdd'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(
      isEdit ? tt('categories.modalEdit') : tt('categories.modalAdd'),
      html,
      (root, close) => {
        root.querySelector('#cat-cancel-btn').addEventListener('click', close);

        root.querySelectorAll('#cat-color-grid .swatch-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedColor = btn.dataset.color;
            root
              .querySelectorAll('#cat-color-grid .swatch-btn')
              .forEach((b) => b.classList.remove('selected'));
            btn.classList.add('selected');
          });
        });

        root.querySelectorAll('#cat-icon-grid .icon-choice-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedIcon = btn.dataset.icon;
            root
              .querySelectorAll('#cat-icon-grid .icon-choice-btn')
              .forEach((b) => b.classList.remove('selected'));
            btn.classList.add('selected');
          });
        });

        root.querySelector('#category-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const name = root.querySelector('#cat-name-input').value.trim();
          if (!name) return;
          if (isEdit) {
            App.Store.updateCategory(existingCategory.id, {
              name,
              color: selectedColor,
              icon: selectedIcon,
            });
            App.UI.showToast(tt('categories.updatedToast'));
          } else {
            App.Store.addCategory(name, selectedColor, selectedIcon);
            App.UI.showToast(tt('categories.addedToast'));
          }
          close();
        });
      }
    );
  }

  App.Features = App.Features || {};
  App.Features.Categories = { renderCategoriesView };
})(window);
