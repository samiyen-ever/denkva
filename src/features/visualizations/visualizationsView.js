/* ==========================================================================
   MaaşAkışı - Çoklu Görselleştirme Paneli (Sankey / Pasta / Kavanoz Geçişi)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderVisualizationsSection(container) {
    const state = App.Store.getState();
    const breakdown = App.Store.getBudgetBreakdown();
    const health = App.Store.getBudgetHealth();
    const { escapeHtml } = App.Utils;
    const { renderIcon } = App.Icons;
    const tt = (k, p, fb) => (App.I18n ? App.I18n.t(k, p, fb) : fb);
    const mode = state.vizMode || 'sankey';

    const subtitleMap = {
      sankey: tt('viz.subSankey', null, 'Gelirlerinizden kategorilere ve kalan bütçeye para akışı'),
      donut: tt('viz.subDonut', null, 'Kategorilerin toplam içindeki oranları ve tutarları'),
      jars: tt('viz.subJars', null, 'Kalan cüzdanınız ve her kategori için doluluk kavanozları'),
    };

    const statusBadgeHtml =
      health.level !== 'empty'
        ? `<span class="health-pill ${health.level}">${escapeHtml(health.badge)}</span>`
        : '';

    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">
            ${renderIcon('pie-chart', 18)}
            <span>${escapeHtml(tt('viz.title', null, 'Görsel Bütçe'))}</span>
            ${statusBadgeHtml}
          </h2>
          <p class="card-subtitle">${escapeHtml(subtitleMap[mode] || subtitleMap.sankey)}</p>
        </div>

        <div class="viz-switcher" role="tablist" aria-label="${escapeHtml(tt('viz.title', null, 'Görsel Bütçe'))}">
          <button type="button" class="viz-switch-btn ${mode === 'sankey' ? 'active' : ''}" data-viz="sankey">
            ${renderIcon('flow', 15)}
            <span>${escapeHtml(tt('viz.sankey', null, 'Akış'))}</span>
          </button>
          <button type="button" class="viz-switch-btn ${mode === 'donut' ? 'active' : ''}" data-viz="donut">
            ${renderIcon('pie-chart', 15)}
            <span>${escapeHtml(tt('viz.donut', null, 'Pasta'))}</span>
          </button>
          <button type="button" class="viz-switch-btn ${mode === 'jars' ? 'active' : ''}" data-viz="jars">
            ${renderIcon('jar', 15)}
            <span>${escapeHtml(tt('viz.jars', null, 'Kavanoz'))}</span>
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
