/* ==========================================================================
   MaaşAkışı - Faz 12: AES-GCM 256-bit Şifreli Kasa Yedeği (.maas)
   Tarayıcının yerleşik Web Crypto API'sini kullanır (PBKDF2-SHA256 + AES-GCM).
   Parola hiçbir zaman localStorage'a veya state'e kaydedilmez.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

  const VAULT_FORMAT = 'DENKVA_VAULT_V1';
  const ACCEPTED_VAULT_FORMATS = ['DENKVA_VAULT_V1', 'MAAS_AKISI_VAULT_V1'];
  const PBKDF2_ITERATIONS = 250000;
  const MIN_PASSWORD_LEN = 6;
  const getUnsupportedMsg = () => tt('crypto.unsupportedMsg');

  function isSupported() {
    return Boolean(
      global.crypto &&
        global.crypto.subtle &&
        typeof global.crypto.getRandomValues === 'function' &&
        typeof TextEncoder !== 'undefined' &&
        typeof TextDecoder !== 'undefined'
    );
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(String(b64 || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  async function deriveAesKey(password, saltBytes, iterations, usages) {
    const enc = new TextEncoder();
    const baseKey = await global.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return global.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      usages
    );
  }

  async function encryptPayload(payloadObj, password) {
    if (!isSupported()) {
      throw new Error(getUnsupportedMsg());
    }
    const pwd = String(password || '');
    if (pwd.length < MIN_PASSWORD_LEN) {
      throw new Error(tt('crypto.errMinPassword', { min: MIN_PASSWORD_LEN }));
    }

    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    global.crypto.getRandomValues(salt);
    global.crypto.getRandomValues(iv);

    const key = await deriveAesKey(pwd, salt, PBKDF2_ITERATIONS, ['encrypt']);
    const plainBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
    const cipherBuf = await global.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);

    const envelope = {
      format: VAULT_FORMAT,
      kdf: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      cipher: 'AES-256-GCM',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
      exportedAt: new Date().toISOString(),
    };

    return JSON.stringify(envelope, null, 2);
  }

  function isEncryptedVaultText(rawText) {
    try {
      const parsed = JSON.parse(String(rawText || '').trim());
      return Boolean(
        parsed &&
          typeof parsed === 'object' &&
          ACCEPTED_VAULT_FORMATS.includes(parsed.format) &&
          typeof parsed.ciphertext === 'string' &&
          typeof parsed.salt === 'string' &&
          typeof parsed.iv === 'string'
      );
    } catch (e) {
      return false;
    }
  }

  async function decryptVaultText(rawText, password) {
    if (!isSupported()) {
      throw new Error(getUnsupportedMsg());
    }
    let envelope;
    try {
      envelope = JSON.parse(String(rawText || '').trim());
    } catch (e) {
      throw new Error(tt('crypto.errWrongPwdOrCorrupt'));
    }

    if (
      !envelope ||
      !ACCEPTED_VAULT_FORMATS.includes(envelope.format) ||
      typeof envelope.salt !== 'string' ||
      typeof envelope.iv !== 'string' ||
      typeof envelope.ciphertext !== 'string'
    ) {
      throw new Error(tt('crypto.errWrongPwdOrCorrupt'));
    }

    const iterations = Math.max(10000, parseInt(envelope.iterations, 10) || PBKDF2_ITERATIONS);
    try {
      const salt = base64ToBytes(envelope.salt);
      const iv = base64ToBytes(envelope.iv);
      const cipherBytes = base64ToBytes(envelope.ciphertext);
      const key = await deriveAesKey(String(password || ''), salt, iterations, ['decrypt']);
      const plainBuf = await global.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
      const plainStr = new TextDecoder().decode(plainBuf);
      return JSON.parse(plainStr);
    } catch (err) {
      throw new Error(tt('crypto.errWrongPwdOrCorrupt'));
    }
  }

  function openExportEncryptedModal() {
    if (!isSupported()) {
      App.UI.showToast(getUnsupportedMsg(), { duration: 5500 });
      return;
    }
    const { escapeHtml } = App.Utils;

    const html = `
      <form id="vault-export-form" class="form-grid" style="gap:10px;">
        <div class="vault-warning-line">
          ${escapeHtml(tt('crypto.exportWarn'))}
        </div>

        <div class="field">
          <label for="vault-pwd-1">${escapeHtml(tt('crypto.pwdLabel', { min: MIN_PASSWORD_LEN }))}</label>
          <input id="vault-pwd-1" class="input" type="password" minlength="${MIN_PASSWORD_LEN}" required autocomplete="new-password" placeholder="${escapeHtml(tt('crypto.pwdPlaceholder'))}" />
        </div>

        <div class="field">
          <label for="vault-pwd-2">${escapeHtml(tt('crypto.pwdConfirmLabel'))}</label>
          <input id="vault-pwd-2" class="input" type="password" minlength="${MIN_PASSWORD_LEN}" required autocomplete="new-password" placeholder="${escapeHtml(tt('crypto.pwdConfirmPlaceholder'))}" />
        </div>

        <div id="vault-export-err" class="vault-inline-err hidden"></div>

        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="vault-export-cancel" class="btn btn-secondary">${escapeHtml(tt('crypto.cancelBtn'))}</button>
          <button type="submit" id="vault-export-submit" class="btn btn-primary">${escapeHtml(tt('crypto.exportSubmitBtn'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(tt('crypto.exportModalTitle'), html, (root, close) => {
      const p1 = root.querySelector('#vault-pwd-1');
      const p2 = root.querySelector('#vault-pwd-2');
      const errBox = root.querySelector('#vault-export-err');
      const submitBtn = root.querySelector('#vault-export-submit');

      root.querySelector('#vault-export-cancel').addEventListener('click', close);

      root.querySelector('#vault-export-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.classList.add('hidden');
        errBox.textContent = '';

        const v1 = p1.value;
        const v2 = p2.value;
        if (v1.length < MIN_PASSWORD_LEN) {
          errBox.textContent = tt('crypto.errMinPassword', { min: MIN_PASSWORD_LEN });
          errBox.classList.remove('hidden');
          return;
        }
        if (v1 !== v2) {
          errBox.textContent = tt('crypto.errMismatch');
          errBox.classList.remove('hidden');
          return;
        }

        const origTxt = submitBtn.textContent;
        submitBtn.disabled = true;
        submitBtn.textContent = tt('crypto.encrypting');
        try {
          await App.Backup.exportEncryptedVault(v1);
          close();
          App.UI.showToast(tt('crypto.exportSuccessToast'));
        } catch (err) {
          errBox.textContent = (err && err.message) || tt('crypto.errEncryptFailed');
          errBox.classList.remove('hidden');
        } finally {
          if (submitBtn.isConnected) {
            submitBtn.disabled = false;
            submitBtn.textContent = origTxt;
          }
        }
      });
    });
  }

  function openDecryptImportModal(rawText, fileName, onResult) {
    if (!isSupported()) {
      if (typeof onResult === 'function') onResult(false, getUnsupportedMsg());
      return;
    }
    const { escapeHtml } = App.Utils;

    const html = `
      <form id="vault-import-form" class="form-grid" style="gap:10px;">
        <p class="hint-text" style="margin:0;">
          ${tt('crypto.importHintHtml', { fileName: escapeHtml(fileName || tt('crypto.defaultFileName')) })}
        </p>

        <div class="field">
          <label for="vault-imp-pwd">${escapeHtml(tt('crypto.importPwdLabel'))}</label>
          <input id="vault-imp-pwd" class="input" type="password" required autocomplete="current-password" placeholder="${escapeHtml(tt('crypto.importPwdPlaceholder'))}" />
        </div>

        <div id="vault-import-err" class="vault-inline-err hidden"></div>

        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="vault-import-cancel" class="btn btn-secondary">${escapeHtml(tt('crypto.importCancelBtn'))}</button>
          <button type="submit" id="vault-import-submit" class="btn btn-primary">${escapeHtml(tt('crypto.importSubmitBtn'))}</button>
        </div>
      </form>
    `;

    App.UI.openModal(tt('crypto.importModalTitle'), html, (root, close) => {
      const pwdInp = root.querySelector('#vault-imp-pwd');
      const errBox = root.querySelector('#vault-import-err');
      const submitBtn = root.querySelector('#vault-import-submit');

      root.querySelector('#vault-import-cancel').addEventListener('click', close);

      root.querySelector('#vault-import-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.classList.add('hidden');
        errBox.textContent = '';

        const origTxt = submitBtn.textContent;
        submitBtn.disabled = true;
        submitBtn.textContent = tt('crypto.decrypting');
        try {
          const parsed = await decryptVaultText(rawText, pwdInp.value);
          const exportedAtFallback =
            parsed && typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null;

          if (App.Migrations && App.Migrations.validateImportedPayload) {
            const check = App.Migrations.validateImportedPayload(parsed);
            if (!check.ok) {
              throw new Error(tt('crypto.errValidationPreserved', { error: check.error }));
            }
            const ok = App.Store.importFullState(check.data, exportedAtFallback);
            close();
            if (typeof onResult === 'function') {
              onResult(
                ok,
                ok ? tt('crypto.importSuccessToast') : tt('crypto.importFailedPreserved')
              );
            }
            return;
          }

          const candidate =
            parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
          const ok = App.Store.importFullState(candidate, exportedAtFallback);
          close();
          if (typeof onResult === 'function') {
            onResult(
              ok,
              ok ? tt('crypto.importSuccessToast') : tt('crypto.importFailedPreserved')
            );
          }
        } catch (err) {
          errBox.textContent = (err && err.message) || tt('crypto.errWrongPwdOrCorrupt');
          errBox.classList.remove('hidden');
        } finally {
          if (submitBtn.isConnected) {
            submitBtn.disabled = false;
            submitBtn.textContent = origTxt;
          }
        }
      });
    });
  }

  App.CryptoBackup = {
    VAULT_FORMAT,
    PBKDF2_ITERATIONS,
    get UNSUPPORTED_MSG() {
      return getUnsupportedMsg();
    },
    isSupported,
    isEncryptedVaultText,
    encryptPayload,
    decryptVaultText,
    openExportEncryptedModal,
    openDecryptImportModal,
  };
})(window);
