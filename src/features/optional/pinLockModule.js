/* ==========================================================================
   MaaşAkışı v2 — İsteğe Bağlı 4 Haneli Yerel PIN Kilidi
   Varsayılan kapalı · Tuzlu SHA-256 (Web Crypto + saf-JS yedek) · Düz metin saklanmaz
   Yoğun buzlu cam kilit ekranı · Klavye + 390px dairesel tuş takımı · Çift onaylı sıfırlama
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);
  const PIN_STORAGE_KEY = 'maas_akisi_pin_lock_v1';
  const MAX_FAILS = 5;
  const LOCKOUT_MS = 30 * 1000;

  let locked = false;
  let overlayEl = null;
  let enteredDigits = '';
  let lastActivityAt = Date.now();
  let idleTimerId = null;
  let lockoutTimerId = null;
  let onStatusChangeCb = null;
  let listenersBound = false;

  // Güvenli olmayan http:// ortamlar için kompakt saf-JS SHA-256 yedeği
  function sha256HexFallback(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const maxWord = Math.pow(2, 32);
    const words = [];
    const asciiBitLength = ascii.length * 8;
    let hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    hash = hash.slice(0, 8);
    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        const a = hash[0];
        const e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    let result = '';
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j >= 0; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function bytesToHex(buf) {
    const bytes = new Uint8Array(buf);
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  function generateSaltHex() {
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      const arr = new Uint8Array(16);
      global.crypto.getRandomValues(arr);
      return bytesToHex(arr.buffer);
    }
    let s = '';
    for (let i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
  }

  async function hashPin(pin, salt) {
    const payload = `maas_pin_v1:${salt}:${pin}`;
    if (global.crypto && global.crypto.subtle && typeof global.crypto.subtle.digest === 'function') {
      try {
        const enc = new TextEncoder().encode(payload);
        const digest = await global.crypto.subtle.digest('SHA-256', enc);
        return { hash: bytesToHex(digest), alg: 'subtle-sha256' };
      } catch (e) {
        // fallback below
      }
    }
    return { hash: sha256HexFallback(payload), alg: 'js-sha256' };
  }

  function getConfig() {
    const fallback = {
      enabled: false,
      salt: '',
      hash: '',
      alg: '',
      timeoutMin: 0,
      failedAttempts: 0,
      lockoutUntil: 0,
    };
    try {
      const raw = global.localStorage.getItem(PIN_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;
      return {
        enabled: Boolean(parsed.enabled && parsed.hash && parsed.salt),
        salt: String(parsed.salt || ''),
        hash: String(parsed.hash || ''),
        alg: String(parsed.alg || ''),
        timeoutMin: [0, 5, 15].includes(Number(parsed.timeoutMin)) ? Number(parsed.timeoutMin) : 0,
        failedAttempts: Math.max(0, parseInt(parsed.failedAttempts, 10) || 0),
        lockoutUntil: Math.max(0, Number(parsed.lockoutUntil) || 0),
      };
    } catch (e) {
      return fallback;
    }
  }

  function saveConfig(cfg) {
    try {
      global.localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(cfg));
    } catch (e) {
      // Depolama hatası sessizce yutulur
    }
    if (typeof onStatusChangeCb === 'function') {
      onStatusChangeCb(App.Store ? App.Store.getState() : null);
    }
  }

  function clearConfig() {
    try {
      global.localStorage.removeItem(PIN_STORAGE_KEY);
    } catch (e) {
      // ignore
    }
    if (typeof onStatusChangeCb === 'function') {
      onStatusChangeCb(App.Store ? App.Store.getState() : null);
    }
  }

  function isEnabled() {
    return getConfig().enabled;
  }

  function isLocked() {
    return locked;
  }

  function isValidPinFormat(pin) {
    return /^\d{4}$/.test(String(pin || ''));
  }

  async function setPin(pin, timeoutMin) {
    if (!isValidPinFormat(pin)) {
      return { ok: false, error: tt('pin.errFourDigits') };
    }
    const salt = generateSaltHex();
    const res = await hashPin(String(pin), salt);
    const tMin = [0, 5, 15].includes(Number(timeoutMin)) ? Number(timeoutMin) : 0;
    saveConfig({
      enabled: true,
      salt,
      hash: res.hash,
      alg: res.alg,
      timeoutMin: tMin,
      failedAttempts: 0,
      lockoutUntil: 0,
    });
    lastActivityAt = Date.now();
    return { ok: true, alg: res.alg };
  }

  function setTimeoutMinutes(timeoutMin) {
    const cfg = getConfig();
    if (!cfg.enabled) return false;
    const tMin = [0, 5, 15].includes(Number(timeoutMin)) ? Number(timeoutMin) : 0;
    saveConfig({ ...cfg, timeoutMin: tMin });
    lastActivityAt = Date.now();
    return true;
  }

  async function verifyPinRaw(pin) {
    const cfg = getConfig();
    if (!cfg.enabled) return { ok: true };
    const now = Date.now();
    if (cfg.lockoutUntil && now < cfg.lockoutUntil) {
      return { ok: false, lockedOut: true, waitSec: Math.ceil((cfg.lockoutUntil - now) / 1000) };
    }
    const computed = await hashPin(String(pin || ''), cfg.salt);
    if (computed.hash === cfg.hash) {
      saveConfig({ ...cfg, failedAttempts: 0, lockoutUntil: 0 });
      return { ok: true };
    }
    const nextFails = cfg.failedAttempts + 1;
    if (nextFails >= MAX_FAILS) {
      saveConfig({ ...cfg, failedAttempts: 0, lockoutUntil: now + LOCKOUT_MS });
      return { ok: false, lockedOut: true, waitSec: Math.ceil(LOCKOUT_MS / 1000) };
    }
    saveConfig({ ...cfg, failedAttempts: nextFails, lockoutUntil: 0 });
    return { ok: false, attemptsLeft: MAX_FAILS - nextFails };
  }

  async function disablePin(currentPin) {
    const check = await verifyPinRaw(currentPin);
    if (!check.ok) {
      return {
        ok: false,
        error: check.lockedOut
          ? tt('pin.errTooManyWait', { sec: check.waitSec })
          : tt('pin.errWrongCurrent', { left: check.attemptsLeft }),
      };
    }
    clearConfig();
    removeOverlay();
    return { ok: true };
  }

  function removeOverlay() {
    locked = false;
    enteredDigits = '';
    if (lockoutTimerId) {
      clearInterval(lockoutTimerId);
      lockoutTimerId = null;
    }
    if (overlayEl && overlayEl.parentNode) {
      overlayEl.parentNode.removeChild(overlayEl);
    }
    overlayEl = null;
    lastActivityAt = Date.now();
  }

  function updateDotsUi() {
    if (!overlayEl) return;
    overlayEl.querySelectorAll('.pin-dot').forEach((dot, idx) => {
      dot.classList.toggle('filled', idx < enteredDigits.length);
    });
  }

  function triggerShake(message) {
    if (!overlayEl) return;
    const card = overlayEl.querySelector('.pin-lock-card');
    const errEl = overlayEl.querySelector('#pin-lock-error');
    if (errEl) errEl.textContent = message || '';
    if (card) {
      card.classList.remove('is-shake');
      void card.offsetWidth;
      card.classList.add('is-shake');
    }
  }

  function syncLockoutCountdown() {
    if (!overlayEl) return;
    if (lockoutTimerId) {
      clearInterval(lockoutTimerId);
      lockoutTimerId = null;
    }
    const tick = () => {
      if (!overlayEl) return;
      const cfg = getConfig();
      const remMs = cfg.lockoutUntil ? cfg.lockoutUntil - Date.now() : 0;
      const errEl = overlayEl.querySelector('#pin-lock-error');
      const keys = overlayEl.querySelectorAll('[data-pin-key], #pin-key-back');
      if (remMs > 0) {
        const sec = Math.ceil(remMs / 1000);
        if (errEl) {
          errEl.dataset.lockout = '1';
          errEl.textContent = tt('pin.lockoutCountdown', { sec });
        }
        keys.forEach((k) => {
          k.disabled = true;
        });
      } else {
        keys.forEach((k) => {
          k.disabled = false;
        });
        if (lockoutTimerId) {
          clearInterval(lockoutTimerId);
          lockoutTimerId = null;
        }
        if (errEl && errEl.dataset.lockout === '1') {
          errEl.textContent = '';
          delete errEl.dataset.lockout;
        }
      }
    };
    tick();
    const cfg = getConfig();
    if (cfg.lockoutUntil && cfg.lockoutUntil > Date.now()) {
      lockoutTimerId = setInterval(tick, 500);
    }
  }

  async function verifyAndUnlock(pin) {
    const res = await verifyPinRaw(pin);
    if (res.ok) {
      removeOverlay();
      if (App.UI && App.UI.showToast) App.UI.showToast(tt('pin.unlockedToast'));
      return { ok: true };
    }
    enteredDigits = '';
    updateDotsUi();
    if (res.lockedOut) {
      triggerShake(tt('pin.errLockedOut', { sec: res.waitSec }));
      syncLockoutCountdown();
    } else {
      triggerShake(tt('pin.errWrongPin', { left: res.attemptsLeft }));
    }
    return res;
  }

  function handleDigitInput(digit) {
    if (!locked || !overlayEl) return;
    const cfg = getConfig();
    if (cfg.lockoutUntil && cfg.lockoutUntil > Date.now()) return;
    if (enteredDigits.length >= 4) return;
    enteredDigits += String(digit);
    updateDotsUi();
    const errEl = overlayEl.querySelector('#pin-lock-error');
    if (errEl) errEl.textContent = '';
    if (enteredDigits.length === 4) {
      const code = enteredDigits;
      setTimeout(() => {
        if (locked) verifyAndUnlock(code);
      }, 90);
    }
  }

  function handleBackspace() {
    if (!locked || !overlayEl) return;
    if (enteredDigits.length > 0) {
      enteredDigits = enteredDigits.slice(0, -1);
      updateDotsUi();
    }
  }

  function lockNow() {
    if (!isEnabled()) return false;
    if (locked && overlayEl) return true;
    locked = true;
    enteredDigits = '';

    const esc = App.Utils && App.Utils.escapeHtml ? App.Utils.escapeHtml : (s) => String(s);
    overlayEl = document.createElement('div');
    overlayEl.id = 'pin-lock-overlay';
    overlayEl.className = 'pin-lock-overlay';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-label', tt('pin.screenAria'));
    overlayEl.innerHTML = `
      <div class="pin-lock-card">
        <div class="pin-lock-ico" aria-hidden="true">🔒</div>
        <h2 class="pin-lock-title">${esc(tt('pin.lockedTitle'))}</h2>
        <p class="pin-lock-sub">${esc(tt('pin.lockedSub'))}</p>

        <div class="pin-dots" aria-label="${esc(tt('pin.dotsAria'))}">
          <span class="pin-dot"></span>
          <span class="pin-dot"></span>
          <span class="pin-dot"></span>
          <span class="pin-dot"></span>
        </div>

        <div id="pin-lock-error" class="pin-lock-error" role="alert"></div>

        <div class="pin-keypad" role="group" aria-label="${esc(tt('pin.keypadAria'))}">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
            .map((n) => `<button type="button" class="pin-key" data-pin-key="${n}">${n}</button>`)
            .join('')}
          <span class="pin-key-spacer" aria-hidden="true"></span>
          <button type="button" class="pin-key" data-pin-key="0">0</button>
          <button type="button" id="pin-key-back" class="pin-key pin-key-aux" aria-label="${esc(tt('pin.backspaceAria'))}">⌫</button>
        </div>

        <button type="button" id="pin-forgot-btn" class="tag-reset-btn pin-forgot-btn">
          ${esc(tt('pin.forgotBtn'))}
        </button>

        <div id="pin-forgot-panel" class="pin-forgot-panel hidden">
          <p class="pin-forgot-warn">
            ${tt('pin.forgotWarnHtml')}
          </p>
          <label class="pin-forgot-check">
            <input type="checkbox" id="pin-forgot-confirm-chk" />
            <span>${esc(tt('pin.forgotConfirmLabel'))}</span>
          </label>
          <div class="pin-forgot-actions">
            <button type="button" id="pin-forgot-cancel" class="btn btn-secondary btn-sm">${esc(tt('pin.cancelBtn'))}</button>
            <button type="button" id="pin-forgot-wipe" class="btn btn-danger-soft btn-sm" disabled>${esc(tt('pin.forgotWipeBtn'))}</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlayEl);

    overlayEl.querySelectorAll('[data-pin-key]').forEach((btn) => {
      btn.addEventListener('click', () => handleDigitInput(btn.dataset.pinKey));
    });
    overlayEl.querySelector('#pin-key-back').addEventListener('click', handleBackspace);

    const forgotBtn = overlayEl.querySelector('#pin-forgot-btn');
    const forgotPanel = overlayEl.querySelector('#pin-forgot-panel');
    const forgotChk = overlayEl.querySelector('#pin-forgot-confirm-chk');
    const forgotWipe = overlayEl.querySelector('#pin-forgot-wipe');
    const forgotCancel = overlayEl.querySelector('#pin-forgot-cancel');

    forgotBtn.addEventListener('click', () => {
      forgotPanel.classList.toggle('hidden');
      forgotChk.checked = false;
      forgotWipe.disabled = true;
    });
    forgotCancel.addEventListener('click', () => {
      forgotPanel.classList.add('hidden');
      forgotChk.checked = false;
      forgotWipe.disabled = true;
    });
    forgotChk.addEventListener('change', () => {
      forgotWipe.disabled = !forgotChk.checked;
    });
    forgotWipe.addEventListener('click', () => {
      if (!forgotChk.checked) return;
      clearConfig();
      removeOverlay();
      if (App.Store && App.Store.resetAllData) {
        App.Store.resetAllData();
      }
      if (App.UI && App.UI.showToast) {
        App.UI.showToast(tt('pin.wipedToast'));
      }
    });

    syncLockoutCountdown();
    return true;
  }

  function onCaptureKeyDown(e) {
    if (!locked) return;
    // Kilitliyken alttaki Ctrl+K / Esc vb. tüm kısayolları engelle
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      handleDigitInput(e.key);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      e.stopImmediatePropagation();
      handleBackspace();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      enteredDigits = '';
      updateDotsUi();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  function onUserActivity() {
    if (!locked) lastActivityAt = Date.now();
  }

  function initPinLock(opts) {
    if (opts && typeof opts.onStatusChange === 'function') {
      onStatusChangeCb = opts.onStatusChange;
    }
    if (!listenersBound) {
      listenersBound = true;
      document.addEventListener('keydown', onCaptureKeyDown, true);
      ['click', 'mousemove', 'touchstart', 'scroll'].forEach((ev) => {
        document.addEventListener(ev, onUserActivity, { passive: true });
      });
    }

    const isDemo = Boolean(App.Features.DemoMode && App.Features.DemoMode.isDemoMode());
    if (isEnabled() && !isDemo) {
      lockNow();
    }

    if (idleTimerId) clearInterval(idleTimerId);
    idleTimerId = setInterval(() => {
      const demoNow = Boolean(App.Features.DemoMode && App.Features.DemoMode.isDemoMode());
      if (locked || demoNow) return;
      const cfg = getConfig();
      if (!cfg.enabled || !cfg.timeoutMin) return;
      if (Date.now() - lastActivityAt >= cfg.timeoutMin * 60 * 1000) {
        lockNow();
      }
    }, 15000);
  }

  function openPinSettingsModal() {
    const cfg = getConfig();
    const esc = App.Utils && App.Utils.escapeHtml ? App.Utils.escapeHtml : (s) => String(s);
    const html = cfg.enabled
      ? `
        <div class="form-grid" style="gap:12px;">
          <div class="pin-status-banner">
            <span>🔒 <strong>${esc(tt('pin.statusActive'))}</strong></span>
            <span class="sub-badge">${esc(cfg.timeoutMin > 0 ? tt('pin.timeoutShortMin', { min: cfg.timeoutMin }) : tt('pin.timeoutOnStart'))}</span>
          </div>

          <div class="field">
            <label for="pin-timeout-sel">${esc(tt('pin.autoLockDurationLabel'))}</label>
            <select id="pin-timeout-sel" class="select">
              <option value="0" ${cfg.timeoutMin === 0 ? 'selected' : ''}>${esc(tt('pin.timeoutOnStart'))}</option>
              <option value="5" ${cfg.timeoutMin === 5 ? 'selected' : ''}>${esc(tt('pin.timeout5m'))}</option>
              <option value="15" ${cfg.timeoutMin === 15 ? 'selected' : ''}>${esc(tt('pin.timeout15m'))}</option>
            </select>
          </div>

          <div class="pin-settings-sep"></div>

          <form id="pin-disable-form" class="form-grid" style="gap:8px;">
            <div class="field">
              <label for="pin-cur-input">${esc(tt('pin.currentPinToRemoveLabel'))}</label>
              <input id="pin-cur-input" class="input" type="password" inputmode="numeric" maxlength="4" placeholder="••••" required />
            </div>
            <div id="pin-set-err" class="pin-lock-error" style="text-align:left;"></div>
            <div class="modal-actions" style="justify-content:space-between; margin-top:4px;">
              <button type="button" id="pin-lock-now-btn" class="btn btn-secondary btn-sm">${esc(tt('pin.lockNowBtn'))}</button>
              <button type="submit" class="btn btn-danger-soft btn-sm">${esc(tt('pin.removePinBtn'))}</button>
            </div>
          </form>
        </div>
      `
      : `
        <form id="pin-enable-form" class="form-grid" style="gap:12px;">
          <div class="pin-warn-box">
            ${esc(tt('pin.setupWarn'))}
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="pin-new-1">${esc(tt('pin.newPinLabel'))}</label>
              <input id="pin-new-1" class="input" type="password" inputmode="numeric" maxlength="4" placeholder="${esc(tt('pin.newPinPlaceholder'))}" required />
            </div>
            <div class="field">
              <label for="pin-new-2">${esc(tt('pin.confirmPinLabel'))}</label>
              <input id="pin-new-2" class="input" type="password" inputmode="numeric" maxlength="4" placeholder="${esc(tt('pin.confirmPinPlaceholder'))}" required />
            </div>
          </div>
          <div class="field">
            <label for="pin-timeout-sel">${esc(tt('pin.autoLockLabel'))}</label>
            <select id="pin-timeout-sel" class="select">
              <option value="0" selected>${esc(tt('pin.timeoutOnStart'))}</option>
              <option value="5">${esc(tt('pin.timeout5m'))}</option>
              <option value="15">${esc(tt('pin.timeout15m'))}</option>
            </select>
          </div>
          <div id="pin-set-err" class="pin-lock-error" style="text-align:left;"></div>
          <div class="modal-actions" style="justify-content:space-between; margin-top:4px;">
            <button type="button" id="pin-cancel-btn" class="btn btn-secondary">${esc(tt('common.cancel'))}</button>
            <button type="submit" class="btn btn-primary">${esc(tt('pin.enablePinBtn'))}</button>
          </div>
        </form>
      `;

    App.UI.openModal(tt('pin.modalTitle'), html, (root, close) => {
      if (cfg.enabled) {
        const timeoutSel = root.querySelector('#pin-timeout-sel');
        timeoutSel.addEventListener('change', () => {
          setTimeoutMinutes(parseInt(timeoutSel.value, 10) || 0);
          App.UI.showToast(tt('pin.timeoutUpdatedToast'));
        });
        root.querySelector('#pin-lock-now-btn').addEventListener('click', () => {
          close();
          lockNow();
        });
        root.querySelector('#pin-disable-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const errEl = root.querySelector('#pin-set-err');
          const cur = root.querySelector('#pin-cur-input').value.trim();
          const res = await disablePin(cur);
          if (!res.ok) {
            errEl.textContent = res.error;
            return;
          }
          App.UI.showToast(tt('pin.removedToast'));
          close();
        });
      } else {
        root.querySelector('#pin-cancel-btn').addEventListener('click', close);
        root.querySelector('#pin-enable-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const errEl = root.querySelector('#pin-set-err');
          const p1 = root.querySelector('#pin-new-1').value.trim();
          const p2 = root.querySelector('#pin-new-2').value.trim();
          const tMin = parseInt(root.querySelector('#pin-timeout-sel').value, 10) || 0;
          if (!isValidPinFormat(p1)) {
            errEl.textContent = tt('pin.errFourDigits');
            return;
          }
          if (p1 !== p2) {
            errEl.textContent = tt('pin.errMismatch');
            return;
          }
          const res = await setPin(p1, tMin);
          if (!res.ok) {
            errEl.textContent = res.error;
            return;
          }
          App.UI.showToast(tt('pin.enabledToast'));
          close();
        });
      }
    });
  }

  App.Features = App.Features || {};
  App.Features.PinLock = {
    initPinLock,
    getConfig,
    isEnabled,
    isLocked,
    lockNow,
    verifyAndUnlock,
    setPin,
    disablePin,
    setTimeoutMinutes,
    openPinSettingsModal,
  };
})(window);
