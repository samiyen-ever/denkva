/* ==========================================================================
   MaaşAkışı - Kategori Yönetimi Modülü (Ekle / Sil / Ad / Renk / İkon)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderCategoriesView(container) {
    const state = App.Store.getState();
    const { escapeHtml, formatMoney } = App.Utils;
    const { renderIcon } = App.Icons;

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
            <h2 class="card-title">${renderIcon('layers', 18)} Kategoriler</h2>
            <p class="card-subtitle">Kategorilerin adını, rengini ve ikonunu dilediğiniz gibi özelleştirebilirsiniz.</p>
          </div>
          <button type="button" id="add-category-btn" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 16)}
            Yeni Kategori
          </button>
        </div>

        <div class="category-grid">
          ${state.categories
            .map((cat) => {
              const count = countByCat[cat.id] || 0;
              const sum = totalsByCat[cat.id] || 0;
              return `
                <div class="list-item">
                  <div class="list-item-left">
                    <span class="cat-badge-icon" style="background:${escapeHtml(cat.color)};">
                      ${renderIcon(cat.icon, 19)}
                    </span>
                    <div>
                      <div class="item-title">${escapeHtml(cat.name)}</div>
                      <div class="item-meta">
                        ${count > 0 ? `${count} harcama · ${formatMoney(sum, state)}` : 'Henüz harcama yok'}
                      </div>
                    </div>
                  </div>
                  <div class="list-item-right">
                    <button type="button" class="btn-icon-sm" data-action="edit-cat" data-id="${cat.id}" title="Düzenle">
                      ${renderIcon('edit', 16)}
                    </button>
                    <button type="button" class="btn-icon-sm danger" data-action="delete-cat" data-id="${cat.id}" title="Sil">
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
          App.UI.showToast('En az 1 kategori bulunmalıdır.');
          return;
        }
        const cat = state.categories.find((c) => c.id === btn.dataset.id);
        if (!cat) return;
        const usedCount = countByCat[cat.id] || 0;
        const msg =
          usedCount > 0
            ? `"${cat.name}" kategorisini silmek istiyor musunuz? Bu kategorideki ${usedCount} harcama diğer kategoriye aktarılacak.`
            : `"${cat.name}" kategorisini silmek istiyor musunuz?`;
        if (global.confirm(msg)) {
          App.Store.deleteCategory(cat.id);
          App.UI.showToast('Kategori silindi.');
        }
      });
    });
  }

  function openCategoryModal(existingCategory) {
    const isEdit = Boolean(existingCategory);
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
          aria-label="Renk seç"
        ></button>
      `
    ).join('');

    const iconsHtml = App.Defaults.CATEGORY_ICONS.map(
      (ic) => `
        <button
          type="button"
          class="icon-choice-btn ${ic.id === selectedIcon ? 'selected' : ''}"
          data-icon="${ic.id}"
          title="${ic.label}"
        >
          ${App.Icons.renderIcon(ic.id, 18)}
        </button>
      `
    ).join('');

    const html = `
      <form id="category-form" class="form-grid">
        <div class="field">
          <label for="cat-name-input">Kategori Adı</label>
          <input
            id="cat-name-input"
            class="input"
            type="text"
            placeholder="Örn: Spor, Evcil Hayvan, Kişisel Bakım"
            required
            value="${existingCategory ? App.Utils.escapeHtml(existingCategory.name) : ''}"
          />
        </div>

        <div class="field">
          <label>Renk Seçin</label>
          <div class="swatch-grid" id="cat-color-grid">${swatchesHtml}</div>
        </div>

        <div class="field">
          <label>İkon Seçin</label>
          <div class="icon-picker-grid" id="cat-icon-grid">${iconsHtml}</div>
        </div>

        <div class="modal-actions">
          <button type="button" id="cat-cancel-btn" class="btn btn-secondary">İptal</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Güncelle' : 'Kategori Ekle'}</button>
        </div>
      </form>
    `;

    App.UI.openModal(
      isEdit ? 'Kategoriyi Düzenle' : 'Yeni Kategori Ekle',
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
            App.UI.showToast('Kategori güncellendi.');
          } else {
            App.Store.addCategory(name, selectedColor, selectedIcon);
            App.UI.showToast('Yeni kategori eklendi.');
          }
          close();
        });
      }
    );
  }

  App.Features = App.Features || {};
  App.Features.Categories = { renderCategoriesView };
})(window);
