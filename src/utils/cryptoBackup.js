/* ==========================================================================
   MaaşAkışı - Faz 12: AES-GCM 256-bit Şifreli Kasa Yedeği (.maas)
   Tarayıcının yerleşik Web Crypto API'sini kullanır (PBKDF2-SHA256 + AES-GCM).
   Parola hiçbir zaman localStorage'a veya state'e kaydedilmez.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  const VAULT_FORMAT = 'DENKVA_VAULT_V1';
  const ACCEPTED_VAULT_FORMATS = ['DENKVA_VAULT_V1', 'MAAS_AKISI_VAULT_V1'];
  const PBKDF2_ITERATIONS = 250000;
  const MIN_PASSWORD_LEN = 6;
  const UNSUPPORTED_MSG =
    'Şifreli yedek için localhost/HTTPS ortamı gerekir; şimdilik standart JSON yedeği kullanabilirsin.';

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
      throw new Error(UNSUPPORTED_MSG);
    }
    const pwd = String(password || '');
    if (pwd.length < MIN_PASSWORD_LEN) {
      throw new Error(`Parola en az ${MIN_PASSWORD_LEN} karakter olmalıdır.`);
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
      throw new Error(UNSUPPORTED_MSG);
    }
    let envelope;
    try {
      envelope = JSON.parse(String(rawText || '').trim());
    } catch (e) {
      throw new Error('Parola hatalı veya dosya bozuk.');
    }

    if (
      !envelope ||
      !ACCEPTED_VAULT_FORMATS.includes(envelope.format) ||
      typeof envelope.salt !== 'string' ||
      typeof envelope.iv !== 'string' ||
      typeof envelope.ciphertext !== 'string'
    ) {
      throw new Error('Parola hatalı veya dosya bozuk.');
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
      throw new Error('Parola hatalı veya dosya bozuk.');
    }
  }

  function openExportEncryptedModal() {
    if (!isSupported()) {
      App.UI.showToast(UNSUPPORTED_MSG, { duration: 5500 });
      return;
    }

    const html = `
      <form id="vault-export-form" class="form-grid" style="gap:10px;">
        <div class="vault-warning-line">
          ⚠️ Parolan hiçbir yere kaydedilmez; unutulursa şifreli yedek kurtarılamaz.
        </div>

        <div class="field">
          <label for="vault-pwd-1">Kasa Parolası (en az ${MIN_PASSWORD_LEN} karakter)</label>
          <input id="vault-pwd-1" class="input" type="password" minlength="${MIN_PASSWORD_LEN}" required autocomplete="new-password" placeholder="Güçlü bir parola belirle" />
        </div>

        <div class="field">
          <label for="vault-pwd-2">Parola Tekrarı</label>
          <input id="vault-pwd-2" class="input" type="password" minlength="${MIN_PASSWORD_LEN}" required autocomplete="new-password" placeholder="Parolayı tekrar yaz" />
        </div>

        <div id="vault-export-err" class="vault-inline-err hidden"></div>

        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="vault-export-cancel" class="btn btn-secondary">İptal</button>
          <button type="submit" id="vault-export-submit" class="btn btn-primary">🔐 Şifrele & İndir (.denkva)</button>
        </div>
      </form>
    `;

    App.UI.openModal('🔐 Şifreli Kasa Yedeği İndir (.denkva)', html, (root, close) => {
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
          errBox.textContent = `Parola en az ${MIN_PASSWORD_LEN} karakter olmalıdır.`;
          errBox.classList.remove('hidden');
          return;
        }
        if (v1 !== v2) {
          errBox.textContent = 'Girilen parolalar birbiriyle eşleşmiyor.';
          errBox.classList.remove('hidden');
          return;
        }

        const origTxt = submitBtn.textContent;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Şifreleniyor...';
        try {
          await App.Backup.exportEncryptedVault(v1);
          close();
          App.UI.showToast('🔐 Şifreli kasa yedeği (.denkva) indirildi.');
        } catch (err) {
          errBox.textContent = (err && err.message) || 'Şifreleme sırasında hata oluştu.';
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
      if (typeof onResult === 'function') onResult(false, UNSUPPORTED_MSG);
      return;
    }
    const { escapeHtml } = App.Utils;

    const html = `
      <form id="vault-import-form" class="form-grid" style="gap:10px;">
        <p class="hint-text" style="margin:0;">
          <strong>${escapeHtml(fileName || 'Şifreli Kasa Yedeği')}</strong> dosyasını çözmek için kasa parolasını gir. Yanlış parolada mevcut verilerin korunur.
        </p>

        <div class="field">
          <label for="vault-imp-pwd">Kasa Parolası</label>
          <input id="vault-imp-pwd" class="input" type="password" required autocomplete="current-password" placeholder="Parolayı yaz" />
        </div>

        <div id="vault-import-err" class="vault-inline-err hidden"></div>

        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" id="vault-import-cancel" class="btn btn-secondary">Vazgeç</button>
          <button type="submit" id="vault-import-submit" class="btn btn-primary">🔓 Çöz & Geri Yükle</button>
        </div>
      </form>
    `;

    App.UI.openModal('🔐 Şifreli Yedek Geri Yükle (.denkva / .maas)', html, (root, close) => {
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
        submitBtn.textContent = 'Çözülüyor...';
        try {
          const parsed = await decryptVaultText(rawText, pwdInp.value);
          const exportedAtFallback =
            parsed && typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null;

          if (App.Migrations && App.Migrations.validateImportedPayload) {
            const check = App.Migrations.validateImportedPayload(parsed);
            if (!check.ok) {
              throw new Error(check.error + ' Mevcut verileriniz korundu.');
            }
            const ok = App.Store.importFullState(check.data, exportedAtFallback);
            close();
            if (typeof onResult === 'function') {
              onResult(
                ok,
                ok
                  ? '🔓 Şifreli kasa yedeğinden başarıyla geri yüklendi!'
                  : 'Yedek yüklenemedi; mevcut verileriniz korundu.'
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
              ok
                ? '🔓 Şifreli kasa yedeğinden başarıyla geri yüklendi!'
                : 'Yedek yüklenemedi; mevcut verileriniz korundu.'
            );
          }
        } catch (err) {
          errBox.textContent = (err && err.message) || 'Parola hatalı veya dosya bozuk.';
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
    UNSUPPORTED_MSG,
    isSupported,
    isEncryptedVaultText,
    encryptPayload,
    decryptVaultText,
    openExportEncryptedModal,
    openDecryptImportModal,
  };
})(window);
