/* ==========================================================================
   MaaşAkışı - Çoklu Görselleştirme Paneli (Sankey / Pasta / Kavanoz Geçişi)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderVisualizationsSection(container) {
    const state = App.Store.getState();
    const breakdown = App.Store.getBudgetBreakdown();
    const health = App.Store.getBudgetHealth();
    const { renderIcon } = App.Icons;
    const mode = state.vizMode || 'sankey';

    const subtitleMap = {
      sankey: 'Gelirlerinizden kategorilere ve kalan bütçeye para akışı',
      donut: 'Kategorilerin toplam içindeki oranları ve tutarları',
      jars: 'Kalan cüzdanınız ve her kategori için doluluk kavanozları',
    };

    const statusBadgeHtml =
      health.level !== 'empty'
        ? `<span class="health-pill ${health.level}">${App.Utils.escapeHtml(health.badge)}</span>`
        : '';

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">
            ${renderIcon('pie-chart', 18)}
            <span>Görsel Bütçe</span>
            ${statusBadgeHtml}
          </h2>
          <p class="card-subtitle">${subtitleMap[mode] || subtitleMap.sankey}</p>
        </div>

        <div class="viz-switcher" role="tablist" aria-label="Görselleştirme türü">
          <button type="button" class="viz-switch-btn ${mode === 'sankey' ? 'active' : ''}" data-viz="sankey">
            ${renderIcon('flow', 15)}
            <span>Akış</span>
          </button>
          <button type="button" class="viz-switch-btn ${mode === 'donut' ? 'active' : ''}" data-viz="donut">
            ${renderIcon('pie-chart', 15)}
            <span>Pasta</span>
          </button>
          <button type="button" class="viz-switch-btn ${mode === 'jars' ? 'active' : ''}" data-viz="jars">
            ${renderIcon('jar', 15)}
            <span>Kavanoz</span>
          </button>
        </div>
      </div>

      <div id="viz-stage" class="viz-stage"></div>
    `;

    container.querySelectorAll('[data-viz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.Store.setVizMode(btn.dataset.viz);
      });
    });

    const stage = container.querySelector('#viz-stage');
    if (mode === 'donut') {
      App.Features.DonutChart.renderDonut(stage, state, breakdown, health);
    } else if (mode === 'jars') {
      App.Features.JarsView.renderJars(stage, state, breakdown, health);
    } else {
      App.Features.SankeyChart.renderSankey(stage, state, breakdown, health);
    }
  }

  App.Features = App.Features || {};
  App.Features.Visualizations = { renderVisualizationsSection };
})(window);
