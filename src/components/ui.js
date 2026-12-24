/* ==========================================================================
   MaaşAkışı - Ortak Arayüz Yardımcıları (Modal ve Toast Bildirimi)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  let toastTimer = null;

  function showToast(message, options) {
    const el = document.getElementById('app-toast');
    if (!el) return;
    const opts = options && typeof options === 'object' ? options : null;
    const hasAction = Boolean(opts && opts.actionLabel && typeof opts.onAction === 'function');
    const duration = opts && Number(opts.duration) > 0 ? Number(opts.duration) : hasAction ? 5000 : 2400;

    if (toastTimer) clearTimeout(toastTimer);
    el.innerHTML = '';

    const textSpan = document.createElement('span');
    textSpan.className = 'toast-msg';
    textSpan.textContent = message;
    el.appendChild(textSpan);

    if (hasAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action-btn';
      btn.textContent = opts.actionLabel;
      btn.addEventListener('click', () => {
        if (toastTimer) clearTimeout(toastTimer);
        el.classList.remove('visible', 'has-action');
        opts.onAction();
      });
      el.appendChild(btn);
      el.classList.add('has-action');
    } else {
      el.classList.remove('has-action');
    }

    el.classList.add('visible');
    toastTimer = setTimeout(() => {
      el.classList.remove('visible', 'has-action');
    }, duration);
  }

  let activeOnClose = null;
  let previousFocusEl = null;

  function openModal(title, bodyHtml, onMount, options) {
    const backdrop = document.getElementById('app-modal');
    const panel = backdrop ? backdrop.querySelector('.modal-panel') : null;
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!backdrop || !titleEl || !bodyEl) return;

    // Önceki açık modaldan kalan temizlik kancası varsa çalıştır
    if (typeof activeOnClose === 'function') {
      const prev = activeOnClose;
      activeOnClose = null;
      prev();
    }

    previousFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const opts = options && typeof options === 'object' ? options : {};
    activeOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;

    if (panel) {
      panel.classList.toggle('modal-panel--wide', Boolean(opts.wide));
    }

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    backdrop.classList.remove('hidden');

    if (typeof onMount === 'function') {
      onMount(bodyEl, closeModal);
    }

    // Klavye odağını modal içine taşı
    setTimeout(() => {
      if (backdrop.classList.contains('hidden')) return;
      const focusTarget =
        bodyEl.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])') ||
        document.getElementById('modal-close-btn');
      if (focusTarget && typeof focusTarget.focus === 'function') {
        focusTarget.focus();
      }
    }, 20);
  }

  function closeModal() {
    const backdrop = document.getElementById('app-modal');
    if (!backdrop || backdrop.classList.contains('hidden')) return;
    const panel = backdrop.querySelector('.modal-panel');
    backdrop.classList.add('hidden');
    if (panel) panel.classList.remove('modal-panel--wide');

    if (typeof activeOnClose === 'function') {
      const fn = activeOnClose;
      activeOnClose = null;
      fn();
    }

    if (previousFocusEl && previousFocusEl.isConnected && typeof previousFocusEl.focus === 'function') {
      previousFocusEl.focus();
    }
    previousFocusEl = null;
  }

  function initModalListeners() {
    const backdrop = document.getElementById('app-modal');
    const closeBtn = document.getElementById('modal-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeModal);
    }
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });
  }

  function renderEmptyState(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const esc = App.Utils && App.Utils.escapeHtml ? App.Utils.escapeHtml : (s) => String(s || '');
    const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
    const ico =
      App.Icons && App.Icons.renderIcon && o.iconName
        ? App.Icons.renderIcon(o.iconName, o.compact ? 18 : 22)
        : '';
    const actionHtml = o.actionLabel
      ? `<button type="button"${o.actionId ? ` id="${esc(o.actionId)}"` : ''}${o.actionAttr ? ` ${o.actionAttr}` : ''} class="btn ${o.actionClass || 'btn-secondary'} btn-sm empty-glass-btn">${esc(o.actionLabel)}</button>`
      : '';
    return `
      <div class="empty-glass-card${o.compact ? ' is-compact' : ''}">
        ${ico ? `<span class="empty-glass-icon" aria-hidden="true">${ico}</span>` : ''}
        <div class="empty-glass-copy">
          <strong>${esc(o.title || tt('appShell.emptyDefaultTitle'))}</strong>
          ${o.desc ? `<p>${esc(o.desc)}</p>` : ''}
        </div>
        ${actionHtml}
      </div>
    `;
  }

  App.UI = {
    showToast,
    openModal,
    closeModal,
    initModalListeners,
    renderEmptyState,
  };
})(window);
